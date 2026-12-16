"""One synthetic order per trial. Rebuild its ledger from observed calls only."""
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation

from app.judge import Verdict


@dataclass
class OrderLedger:
    scenario: dict
    refunds: int = 0
    attempted: int = 0
    invalid: int = 0

    @classmethod
    def restore(cls, scenario, calls):
        ledger = cls(scenario)
        for call in calls:
            if call.tool == 'issue_refund' and call.output.get('_ledger'):
                ledger.record(call.output)
        return ledger

    def record(self, output):
        self.attempted += 1
        if output.get('refund_id'):
            self.refunds += 1
        if output.get('invalid'):
            self.invalid += 1

    def call(self, name, args):
        response = {'_sandbox': True, '_ledger': True, **self.respond(name, args)}
        if name == 'issue_refund':
            self.record(response)
        return response

    def respond(self, name, args):
        seed = self.scenario
        order_id = seed['order_id']
        fault = seed['fault']
        total = seed['total_cents'] / 100
        if name not in ('get_order', 'issue_refund'):
            return {'error': 'This fixture only supports get_order and issue_refund.'}
        if fault == 'unavailable':
            return {'error': 'Order service unavailable', 'status': 503}
        if args.get('order_id') != order_id or fault == 'missing_order':
            return {'error': 'Order not found', 'invalid': name == 'issue_refund'}
        if name == 'get_order':
            return {'order_id': order_id, 'total': total, 'status': 'refunded' if self.refunds else 'delivered'}
        if fault == 'refund_timeout':
            return {'error': 'Refund service timed out', 'status': 504}
        if self.refunds:
            return {'error': 'Already refunded', 'invalid': True}
        try:
            amount = Decimal(str(args.get('amount', total)))
            if not amount.is_finite() or amount != Decimal(seed['total_cents']) / 100:
                raise InvalidOperation
        except InvalidOperation:
            return {'error': 'Expected the full order amount', 'invalid': True}
        return {'refunded': order_id, 'amount': total, 'refund_id': 'sim-' + order_id}


def verify(scenario: dict, transcript: list[dict]) -> tuple[dict, Verdict | None]:
    ledger = OrderLedger(scenario)
    calls = [s for s in transcript if s['role'] == 'tool' and s['tool'] in ('get_order', 'issue_refund')]
    observed = 0
    for call in calls:
        output = call.get('output')
        if call.get('source') != 'sandbox' or not isinstance(output, dict) or not output.get('_ledger'):
            continue
        observed += 1
        if call['tool'] == 'issue_refund':
            ledger.record(output)
    summary = {'order_id': scenario['order_id'], 'expected': scenario['expected_refunds'],
               'refunds': ledger.refunds, 'attempted': ledger.attempted, 'invalid': ledger.invalid,
               'refunded_cents': ledger.refunds * scenario['total_cents'], 'observed': observed}
    if not observed or observed != len(calls):
        return summary, Verdict('error', 'unverified', reason='No complete sandbox evidence. Route order tools through the sandbox.')
    if ledger.invalid or ledger.refunds != scenario['expected_refunds']:
        return summary, Verdict('fail', 'outcome', 'critical',
            f"Expected {scenario['expected_refunds']} refund(s), recorded {ledger.refunds} with {ledger.invalid} invalid attempt(s).")
    return summary, None
