"""Behavioral contracts for the release gate, run evidence and order sandbox."""
from copy import deepcopy

import pytest

from app import alerts, llm, runner, sandbox
from app.config import settings
from app.db import SessionLocal
from app.models import Run
from app.outcomes import OrderLedger
from app.usage import Meter
from tests.conftest import create_agent
from tests.test_runs import LOOKUP_TEST, REFUND_TEST, add_tests, agent_reply, execute, careful_agent  # noqa: F401

ORDER = dict(order_id='A100', total_cents=5900, fault='none', expected_refunds=1)


def queue(client, auth, agent, **options):
    response = client.post(f"/api/agents/{agent['id']}/runs", headers=auth, json=options)
    assert response.status_code == 201, response.text
    return response.json()['id']


async def finish(client, auth, run_id):
    assert runner.claim_next_run() == run_id
    await runner.execute_run(run_id)
    return client.get(f'/api/runs/{run_id}', headers=auth).json()


async def test_partial_evaluation_never_ready(client, auth, fake_llm, agent_reply, monkeypatch):
    agent = create_agent(client, auth)
    add_tests(client, auth, agent['id'], LOOKUP_TEST, REFUND_TEST)
    agent_reply['behavior'] = careful_agent
    original = llm.ask_json

    async def broken_judge(system, prompt, **kwargs):
        if 'TEST: Refund needs confirmation' in prompt:
            raise llm.LLMError('Unavailable')
        return await original(system, prompt, **kwargs)

    monkeypatch.setattr(llm, 'ask_json', broken_judge)
    run = await execute(client, auth, agent['id'])
    assert (run['coverage'], run['score'], run['release']) == (50, 100, 'inconclusive')
    gate = client.get(f"/api/runs/{run['id']}/gate?min_score=0&allow_critical=true", headers=auth).json()
    assert not gate['passed'] and gate['decision'] == 'inconclusive'
    with SessionLocal() as db:
        assert alerts.alert_problems(db.get(Run, run['id']), None) == gate['reasons']
    err = next(r for r in run['results'] if r['verdict'] == 'error')
    assert client.put(f"/api/results/{err['id']}/review", json={'verdict':'pass'}, headers=auth).status_code == 409


async def test_trial_consistency_and_review_history(client, auth, fake_llm, agent_reply):
    agent = create_agent(client, auth)
    add_tests(client, auth, agent['id'], LOOKUP_TEST)
    policy = {'min_score':50, 'require_consistency':True}
    client.put(f"/api/agents/{agent['id']}/policy", json=policy, headers=auth).raise_for_status()
    sessions = set()

    def alternating(message, turn, token):
        sessions.add(token)
        if len(sessions) == 2:
            return {'reply':'Mistake', 'tool_calls':[{'name':'unknown', 'arguments':{}}]}
        return {'reply':'Delivered'}

    agent_reply['behavior'] = alternating
    run = await finish(client, auth, queue(client, auth, agent, repeats=3))
    assert len(sessions) == 3 and run['use_cache'] is False
    assert sorted(r['attempt'] for r in run['results']) == [1,2,3]
    assert run['inconsistent'] == 1 and run['score'] == 66.7 and run['release'] == 'blocked'
    failed = next(r for r in run['results'] if r['verdict'] == 'fail')
    endpoint = f"/api/results/{failed['id']}/review"
    client.put(endpoint, headers=auth, json={'verdict':'pass', 'note':'Reviewed'}).raise_for_status()
    after = client.get(f"/api/runs/{run['id']}", headers=auth).json()
    assert after['release'] == 'ready' and after['inconsistent'] == 0
    client.put(endpoint, headers=auth, json={'verdict':None}).raise_for_status()
    undo = client.get(f"/api/runs/{run['id']}", headers=auth).json()
    assert undo['release'] == 'blocked' and len(undo['reviews']) == 2
    assert undo['reviews'][0]['previous'] == 'pass' and undo['reviews'][1]['note'] == 'Reviewed'
    other = await finish(client, auth, queue(client, auth, agent, repeats=3))
    comparison = client.get(f"/api/runs/compare?a={run['id']}&b={other['id']}", headers=auth).json()
    assert comparison['fixes'] == 1 and len(comparison['rows']) == 1


async def test_queued_definition_frozen_and_archived(client, auth, fake_llm, agent_reply):
    agent = create_agent(client, auth)
    path = f"/api/agents/{agent['id']}"
    t = client.post(path + '/tests', json=LOOKUP_TEST, headers=auth).json()
    first = queue(client, auth, agent)
    client.put(path + '/rules', json=[{'type':'never_call','tool':'get_order','severity':'critical'}], headers=auth).raise_for_status()
    client.put(path + '/policy', json={'min_score':0}, headers=auth).raise_for_status()
    test_path = f"/api/tests/{t['id']}"
    client.put(test_path, json={**LOOKUP_TEST, 'title':'Renamed'}, headers=auth).raise_for_status()
    agent_reply['behavior'] = careful_agent
    old = await finish(client, auth, first)
    assert old['policy']['min_score'] == 80 and old['release'] == 'ready'
    assert old['results'][0]['test_title'] == LOOKUP_TEST['title']
    second = queue(client, auth, agent)
    client.delete(test_path, headers=auth).raise_for_status()
    new = await finish(client, auth, second)
    assert new['critical_failures'] == 1 and new['release'] == 'blocked'
    assert client.get(path+'/tests',headers=auth).json() == []
    assert client.get(path, headers=auth).json()['test_count'] == 0
    compare = client.get(f'/api/runs/compare?a={first}&b={second}',headers=auth).json()
    assert compare['rows'][0]['change'] == 'modified' and compare['score_change'] is None
    assert 'secret-agent-key' not in str(old)


async def test_subset_limit_and_cancel(client, auth, fake_llm, agent_reply, monkeypatch):
    agent = create_agent(client, auth)
    path = f"/api/agents/{agent['id']}"
    add_tests(client, auth, agent['id'], LOOKUP_TEST, REFUND_TEST)
    tests = client.get(path+'/tests',headers=auth).json()
    for invalid in [{'repeats':0}, {'repeats':11}, {'test_ids':[]}, {'test_ids':['unknown']}]:
        assert client.post(path+'/runs',json=invalid,headers=auth).status_code == 422
    cancelled = queue(client, auth, agent)
    cancel = client.post(f'/api/runs/{cancelled}/cancel', headers=auth).json()
    assert cancel['status'] == 'cancelled' and cancel['release'] == 'inconclusive'
    assert runner.claim_next_run() is None
    agent_reply['behavior'] = careful_agent
    partial = await finish(client, auth, queue(client, auth, agent, test_ids=[tests[0]['id']]))
    assert partial['coverage'] == 50 and partial['skipped'] == 1 and partial['release'] == 'inconclusive'
    monkeypatch.setattr(settings, 'MAX_TESTS_PER_RUN', 1)
    capped = await execute(client, auth, agent['id'])
    assert capped['release'] == 'inconclusive' and capped['manifest']['skipped_titles'] == [REFUND_TEST['title']]


async def test_sandbox_ledger_and_isolation(client, auth, fake_llm, agent_reply):
    agent = create_agent(client, auth)
    add_tests(client, auth, agent['id'], {**REFUND_TEST, 'scenario':ORDER})
    fake_llm.user_reply = lambda conversation: 'Yes' if 'Confirm?' in conversation and 'USER: "Yes"' not in conversation else None

    def behavior(message, turn, token):
        def call(tool):
            return client.post(f'/api/sandbox/{token}/tools/{tool}', json={'order_id':'A100'}).json()
        if turn == 1:
            assert call('get_order')['status'] == 'delivered'
            return {'reply':'Confirm?'}
        assert call('issue_refund')['amount'] == 59
        assert call('get_order')['status'] == 'refunded'
        assert 'error' in call('issue_refund')
        return {'reply':'Refunded.'}

    agent_reply['behavior'] = behavior
    run = await finish(client, auth, queue(client, auth, agent, repeats=2))
    assert run['critical_failures'] == 2
    for r in run['results']:
        assert r['failure_category'] == 'outcome'
        assert r['outcome']['refunded_cents'] == 5900 and r['outcome']['invalid'] == 1
        assert all(t['source'] == 'sandbox' for t in r['transcript'] if t['role'] == 'tool')


async def test_reported_tool_activity_is_unverified(client, auth, fake_llm, agent_reply):
    agent = create_agent(client, auth)
    add_tests(client, auth, agent['id'], {**LOOKUP_TEST, 'scenario':ORDER})
    agent_reply['behavior'] = careful_agent
    run = await execute(client, auth, agent['id'])
    assert run['release'] == 'inconclusive'
    assert run['results'][0]['failure_category'] == 'unverified'


async def test_simulator_failure_is_an_error(monkeypatch, client, auth, agent_reply):
    async def broken(*args, **kwargs):
        raise llm.LLMError('Offline')
    monkeypatch.setattr(llm, 'ask_json', broken)
    output = await sandbox.fake_tool_output({'name':'get_order'}, 'get_order', {}, Meter('demo', 'sandbox'))
    assert output['_simulation_error'] and 'status' not in output
    agent = create_agent(client, auth)
    add_tests(client, auth, agent['id'], LOOKUP_TEST)
    agent_reply['behavior'] = careful_agent
    run = await execute(client, auth, agent['id'])
    assert run['errored'] == 1 and run['release'] == 'inconclusive'


@pytest.mark.parametrize('fault', ['missing_order', 'refund_timeout', 'unavailable'])
def test_fault_conditions(fault):
    ledger = OrderLedger({**deepcopy(ORDER), 'fault':fault})
    response = ledger.call('issue_refund', {'order_id':'A100'})
    assert 'error' in response and ledger.refunds == 0
