"""Independent workflow notifications, including when the production API is unreachable."""
import json
import os
import sys
from datetime import datetime, timezone
from urllib.request import Request, build_opener

from check_production import NoRedirect


def notify(kind):
    subject = {'uptime': 'Aegentix production check failed', 'backup': 'Aegentix backup failed',
               'release': 'Aegentix release checks failed'}[kind]
    key, sender, recipient = (os.environ.get(name) for name in ('RESEND_API_KEY', 'RECOVERY_FROM', 'OPS_ALERT_EMAIL'))
    if not all((key, sender, recipient)):
        print('::warning::External alert mail is unconfigured. Check GitHub Actions failure notifications.')
        return
    repo = os.environ['GITHUB_REPOSITORY']
    hour = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H')
    data = {'from': sender, 'to': [recipient], 'subject': subject,
            'text': f'{subject}. Review the failing workflow at https://github.com/{repo}/actions.'}
    request = Request('https://api.resend.com/emails', data=json.dumps(data).encode(),
        headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key,
                 'Idempotency-Key': f'{repo}/{kind}/{hour}', 'User-Agent': 'Aegentix-health/1.0'})
    try:
        with build_opener(NoRedirect).open(request, timeout=15) as response:
            if not 200 <= response.status < 300:
                raise ValueError()
    except Exception:
        sys.exit('Resend notification failed. Check mail configuration.')


if __name__ == '__main__':
    notify(sys.argv[1])
