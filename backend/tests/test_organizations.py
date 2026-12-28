"""Roles from direct report sharing and organizations are independent grants."""
from tests.conftest import create_agent, signup
from tests.test_runs import add_tests, agent_reply, careless_agent, execute, REFUND_TEST  # noqa: F401


async def test_role_changes_audit_and_inherited_reports(client, auth, fake_llm, agent_reply):
    admin, member, outsider = [signup(client, name + '@example.com') for name in ('admin', 'member', 'outsider')]
    def uid(headers):
        return client.get('/api/auth/me', headers=headers).json()['id']
    def create(name):
        response = client.post('/api/organizations', headers=auth, json={'name': name})
        assert response.status_code == 201, response.text
        return '/api/organizations/' + response.json()['id']
    org = create('Research')
    unrelated = create('Engineering')
    agent = create_agent(client, auth)
    private_agent = create_agent(client, outsider)
    path = '/api/agents/' + agent['id']
    share = org + '/agents/' + agent['id']
    admin_path, member_path, owner_path = [org + '/members/' + uid(h) for h in (admin, member, auth)]
    assert client.put(org + '/agents/' + private_agent['id'], headers=auth).status_code == 404
    assert client.put(share, headers=auth).status_code == 204
    assert client.put(share, headers=auth).status_code == 409
    assert client.delete(owner_path, headers=auth).status_code == 403
    assert client.put(admin_path, headers=auth, json={'role': 'admin'}).status_code == 204
    assert client.put(member_path, headers=admin, json={'role': 'admin'}).status_code == 403
    assert client.put(member_path, headers=admin, json={'role': 'viewer'}).status_code == 204
    assert client.delete(share, headers=admin).status_code == 403
    assert client.get(org, headers=outsider).status_code == 404
    assert client.get(org + '/audit', headers=member).status_code == 403
    assert client.get(unrelated + '/audit', headers=admin).status_code == 404
    assert len(client.get(org, headers=admin).json()['members']) == 3
    assert client.get('/api/organizations', headers=member).json()[0]['role'] == 'viewer'
    shared, = client.get('/api/agents', headers=member).json()
    assert shared['role'] == 'viewer' and shared['latest_version']['endpoint_url'] == ''
    assert client.get(path + '/members', headers=admin).status_code == 404
    assert client.get(path, headers=outsider).status_code == 404
    add_tests(client, auth, agent['id'], REFUND_TEST)
    agent_reply['behavior'] = careless_agent
    run = await execute(client, auth, agent['id'])
    review = '/api/results/' + run['results'][0]['id'] + '/review'
    assert client.put(review, headers=member, json={'verdict': 'pass'}).status_code == 403
    assert client.put(member_path, headers=admin, json={'role': 'reviewer'}).status_code == 204
    grant_path = path + '/members/' + uid(member)
    assert client.put(grant_path, headers=auth, json={'role': 'viewer'}).status_code == 200
    assert client.get(path, headers=member).json()['role'] == 'reviewer'
    assert client.put(review, headers=member, json={'verdict': 'pass', 'note': 'Private review'}).status_code == 200
    assert client.delete(member_path, headers=admin).status_code == 204
    assert client.get(path, headers=member).json()['role'] == 'viewer'
    assert client.delete(grant_path, headers=auth).status_code == 204
    assert client.get(path, headers=member).status_code == 404
    assert client.delete(share, headers=auth).status_code == 204
    assert client.get(path, headers=admin).status_code == 404
    history = client.get(org + '/audit', headers=admin)
    actions = {event['action'] for event in history.json()}
    assert {'organization.created', 'agent.attached', 'member.granted', 'member.revoked', 'agent.detached',
            'result.reviewed', 'report.revoked', 'run.started'} <= actions
    for detail in ('Private review', 'example.com', 'secret-agent-key'):
        assert detail not in history.text
    assert client.get(org + '/audit?offset=100', headers=auth).json() == []
    assert client.delete(admin_path, headers=auth).status_code == 204
    assert client.get(org + '/audit', headers=admin).status_code == 404
