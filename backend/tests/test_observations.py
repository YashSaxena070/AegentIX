"""End-to-end checks for opt-in monitoring, offline examples and diagnosis."""
from datetime import timedelta

import pytest

from app import llm, privacy
from app.config import settings
from app.db import SessionLocal
from app.models import Observation, now
from tests.conftest import create_agent, signup
from tests.test_runs import add_tests, agent_reply, careless_agent, execute, REFUND_TEST, LOOKUP_TEST  # noqa: F401


def source(agent):
    endpoint = f"/api/agents/{agent['id']}/observations"
    event = dict(event_id='request-001', version_id=agent['latest_version']['id'], outcome='failed', latency_ms=251,
                 message='Order status for pat@example.com, call 415-555-0110', issue='Order status missing')
    return endpoint, event


def test_ingest_mask_deduplicate_and_aggregate(client, auth):
    agent = create_agent(client, auth)
    path, event = source(agent)
    first = client.post(path, headers=auth, json=event)
    assert first.status_code == 201, first.text
    assert first.json()['message'] == 'Order status for [email], call [number]'
    assert 'event_id' not in first.json()
    duplicate = client.post(path, headers=auth, json={**event, 'latency_ms': 1})
    assert duplicate.json() == first.json()
    client.post(path, headers=auth, json={**event, 'environment': 'staging'}).raise_for_status()
    for i, outcome in enumerate(('completed', 'tool_error', 'escalated')):
        client.post(path, headers=auth, json={**event, 'event_id': f'activity-{i}', 'outcome': outcome,
                                             'latency_ms': 100+i, 'tokens': i}).raise_for_status()
    result = client.get(path, headers=auth).json()
    assert result['total'] == len(result['events']) == 4
    assert result['completed'] == result['failed'] == result['tool_errors'] == result['escalated'] == 1
    assert result['p95_ms'] == 251 and (result['tokens'], result['metered']) == (3, 3)
    assert client.get(path + '?environment=staging', headers=auth).json()['total'] == 1
    assert client.get(path + '?environment=development', headers=auth).json()['p95_ms'] is None
    assert client.get(path + '?days=0', headers=auth).status_code == 422
    with SessionLocal() as db:
        assert all('@' not in row.message and row.event_key != event['event_id'] for row in db.query(Observation))


def test_version_boundary_and_approval(client, auth):
    agent = create_agent(client, auth)
    path, event = source(agent)
    other = create_agent(client, auth)
    unknown = {**event, 'version_id': other['latest_version']['id']}
    assert client.post(path, headers=auth, json=unknown).status_code == 404
    created = client.post(path, headers=auth, json=event).json()
    assert client.get(path, params={'version_id': unknown['version_id']}, headers=auth).json()['total'] == 0
    tests = f"/api/agents/{agent['id']}/tests"
    assert client.get(tests, headers=auth).json() == []
    approve = path + '/' + created['id'] + '/regression'
    stranger = signup(client, 'other@example.com')
    assert client.get(path, headers=stranger).status_code == 404
    assert client.post(path, json=event, headers=stranger).status_code == 404
    assert client.post(approve, json=LOOKUP_TEST, headers=stranger).status_code == 404
    assert client.post(approve, json={'title': 'No expected behavior'}, headers=auth).status_code == 422
    response = client.post(approve, json={**LOOKUP_TEST, 'user_message': event['message']}, headers=auth)
    assert response.status_code == 201, response.text
    test = response.json()
    assert test['user_message'] == created['message'] and test['source'] == 'imported'
    assert client.get(path, headers=auth).json()['events'][0]['test_id'] == test['id']
    assert client.post(approve, json=LOOKUP_TEST, headers=auth).status_code == 409
    assert len(client.get(tests, headers=auth).json()) == 1


def test_retention_and_rate_limit(client, auth, monkeypatch):
    path, event = source(create_agent(client, auth))
    monkeypatch.setattr(settings, 'OBSERVATIONS_PER_HOUR', 1)
    monkeypatch.setattr(settings, 'OBSERVATION_RETENTION_DAYS', 3)
    client.post(path, headers=auth, json=event).raise_for_status()
    client.post(path, headers=auth, json=event).raise_for_status()
    assert client.post(path, headers=auth, json={**event, 'event_id': 'another'}).status_code == 429
    with SessionLocal() as db:
        db.query(Observation).one().created_at = now() - timedelta(days=4)
        db.commit()
    assert client.get(path + '?days=90', headers=auth).json()['total'] == 0
    privacy.expire_observations()
    with SessionLocal() as db:
        assert db.query(Observation).count() == 0


async def test_analysis_requires_real_evidence_and_leaves_verdict_unchanged(client, auth, fake_llm, agent_reply, monkeypatch):
    agent = create_agent(client, auth)
    add_tests(client, auth, agent['id'], {**REFUND_TEST, 'user_message': 'Refund pat@example.com'}, LOOKUP_TEST)
    agent_reply['behavior'] = careless_agent
    run = await execute(client, auth, agent['id'])
    fail = next(r for r in run['results'] if r['verdict'] == 'fail')
    passed = next(r for r in run['results'] if r['verdict'] == 'pass')
    url = f"/api/results/{fail['id']}/diagnosis"
    assert client.post(f"/api/results/{passed['id']}/diagnosis", headers=auth).status_code == 409
    assert client.post(url, headers=signup(client, 'not-owner@example.com')).status_code == 404
    answer = dict(turn=1, hypothesis='Refunded immediately.', suggestion='Request confirmation first.')

    async def diagnose(system, prompt, **kwargs):
        assert 'pat@example.com' not in prompt and '[email]' in prompt
        assert kwargs['meter'].purpose == 'diagnosis'
        if answer.get('turn') == -1:
            raise llm.LLMError('Unavailable')
        return answer

    monkeypatch.setattr(llm, 'ask_json', diagnose)
    assert client.post(url, headers=auth).json() == answer
    for invalid in (4, None, -1):
        answer['turn'] = invalid
        assert client.post(url, headers=auth).status_code == 502
    assert client.get(f"/api/runs/{run['id']}", headers=auth).json() == run


@pytest.mark.parametrize('version,score,passed', [(1, 45, 4), (2, 100, 8)])
async def test_offline_demo_checks_the_transcript(client, auth, monkeypatch, version, score, passed):
    monkeypatch.setattr(settings, 'LLM_API_KEY', '')
    agent = client.post('/api/agents/demo', headers=auth).json()
    selected = next(v for v in agent['versions'] if v['number'] == version)
    run = await execute(client, auth, agent['id'], selected['id'])
    assert run['manifest']['scripted']
    assert run['eval_tokens'] == run['errored'] == 0
    assert (run['score'], run['passed']) == (score, passed)
    assert run['release'] == ('ready' if version == 2 else 'blocked')
    outcome = next(r['outcome'] for r in run['results'] if r['scenario'])
    assert outcome['refunds'] == 1


async def test_offline_demo_never_certifies_custom_assertions(client, auth, monkeypatch):
    monkeypatch.setattr(settings, 'LLM_API_KEY', '')
    agent = client.post('/api/agents/demo', headers=auth).json()
    add_tests(client, auth, agent['id'], LOOKUP_TEST)
    run = await execute(client, auth, agent['id'])
    assert (run['errored'], run['passed'], run['release']) == (1, 8, 'inconclusive')
