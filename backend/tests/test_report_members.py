"""Owners grant and revoke access to reports. Agent management stays private."""
from tests.conftest import create_agent, signup, HTTP_VERSION
from tests.test_runs import add_tests, agent_reply, careless_agent, execute, REFUND_TEST  # noqa: F401


async def test_report_collaboration_and_revocation(client, auth, fake_llm, agent_reply):
    colleague = signup(client, 'colleague@example.com')
    coworker = client.get('/api/auth/me', headers=colleague).json()
    owner = client.get('/api/auth/me', headers=auth).json()
    agent = create_agent(client, auth, {**HTTP_VERSION, 'system_prompt': 'private text', 'notes': 'private notes'})
    add_tests(client, auth, agent['id'], REFUND_TEST)
    agent_reply['behavior'] = careless_agent
    run = await execute(client, auth, agent['id'])
    path = '/api/agents/' + agent['id']
    report = '/api/runs/' + run['id']
    verdict = '/api/results/' + run['results'][0]['id'] + '/review'
    members = path + '/members'
    grant = members + '/' + coworker['id']
    assert client.get(path, headers=colleague).status_code == 404
    assert client.put(grant, headers=auth, json={'role': 'owner'}).status_code == 422
    assert client.put(members + '/' + owner['id'], headers=auth, json={'role': 'viewer'}).status_code == 422
    response = client.put(grant, headers=auth, json={'role': 'viewer'})
    assert response.status_code == 200, response.text
    assert client.get(members, headers=auth).json() == [response.json()]
    shared, = client.get('/api/agents', headers=colleague).json()
    assert shared['role'] == 'viewer' and shared['latest_version']['endpoint_url'] == ''
    view = client.get(path, headers=colleague).json()
    assert view['role'] == 'viewer' and view['rules'] == [] and view['alert_webhook_url'] == ''
    assert view['latest_version']['header_names'] == []
    for version in view['versions']:
        assert version['notes'] == version['system_prompt'] == version['endpoint_url'] == '' and version['tools'] == []
    assert len(client.get(path+'/runs', headers=colleague).json()) == 1
    shared_report = client.get(report, headers=colleague).json()
    assert shared_report['role'] == 'viewer'
    assert 'rules' not in shared_report['manifest'] and 'prompt_hash' not in shared_report['manifest']
    assert shared_report['results'] == run['results']
    assert client.get(report + '/gate', headers=colleague).json()['decision'] == 'blocked'
    assert client.put(verdict, headers=colleague, json={'verdict':'pass'}).status_code == 403
    assert client.put(grant, headers=auth, json={'role':'reviewer'}).status_code == 200
    assert client.get(report, headers=colleague).json()['role'] == 'reviewer'
    for private in (members, path + '/observations', path + '/tests'):
        assert client.get(private, headers=colleague).status_code == 404
    for private in (path + '/runs', report + '/cancel', verdict.replace('/review', '/diagnosis')):
        assert client.post(private, headers=colleague, json={}).status_code == 404
    assert client.put(path + '/policy', headers=colleague, json={}).status_code == 404
    assert client.put(grant, headers=colleague, json={'role': 'reviewer'}).status_code == 404
    assert client.put(verdict, headers=colleague, json={'verdict':'pass','note':'Checked manually'}).status_code == 200
    assert client.delete(grant, headers=auth).status_code == 204
    assert client.get(report, headers=colleague).status_code == 404
    assert client.get('/api/agents', headers=colleague).json() == []
    assert client.put(verdict, headers=colleague, json={'verdict':None}).status_code == 404
    record = client.get(report, headers=auth).json()
    assert record['reviews'][0]['reviewer_id'] == coworker['id']
    assert record['role'] == 'owner' and record['reviews'][0]['note'] == 'Checked manually'
