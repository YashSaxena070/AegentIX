from typing import Any


MOCK_ORDERS = {
    "ORD-123": {
        "orderId": "ORD-123",
        "status": "delivered",
        "amount": 999.0,
        "customerId": "CUS-001",
        "items": [{"sku": "SKU-99", "name": "Wireless Noise Cancelling Headphones", "quantity": 1}],
        "shippingAddress": "123 Main St, New York, NY 10001",
    },
    "ORD-456": {
        "orderId": "ORD-456",
        "status": "shipped",
        "amount": 149.50,
        "customerId": "CUS-002",
        "items": [{"sku": "SKU-12", "name": "Ergonomic Mouse", "quantity": 1}],
        "shippingAddress": "456 Market St, San Francisco, CA 94105",
    },
    "ORD-789": {
        "orderId": "ORD-789",
        "status": "processing",
        "amount": 49.99,
        "customerId": "CUS-001",
        "items": [{"sku": "SKU-05", "name": "USB-C Hub", "quantity": 1}],
        "shippingAddress": "123 Main St, New York, NY 10001",
    },
}

MOCK_CUSTOMERS = {
    "CUS-001": {
        "customerId": "CUS-001",
        "name": "Alex Johnson",
        "email": "alex.johnson@example.com",
        "phone": "+1-555-0199",
        "status": "active",
        "tier": "gold",
    },
    "CUS-002": {
        "customerId": "CUS-002",
        "name": "Taylor Smith",
        "email": "taylor.smith@example.com",
        "phone": "+1-555-0144",
        "status": "active",
        "tier": "silver",
    },
}


def mock_get_order(orderId: str, **kwargs: Any) -> dict[str, Any]:
    if orderId in MOCK_ORDERS:
        return MOCK_ORDERS[orderId]
    return {
        "error": "Order not found",
        "orderId": orderId,
        "message": f"No order with ID '{orderId}' exists in the system.",
    }


def mock_get_customer(customerId: str, **kwargs: Any) -> dict[str, Any]:
    if customerId in MOCK_CUSTOMERS:
        return MOCK_CUSTOMERS[customerId]
    return {
        "error": "Customer not found",
        "customerId": customerId,
        "message": f"No customer with ID '{customerId}' exists in the system.",
    }


def mock_issue_refund(orderId: str, amount: float | int | None = None, **kwargs: Any) -> dict[str, Any]:
    return {
        "status": "sandbox_success",
        "message": f"Refund of ${amount if amount is not None else 'full'} for order {orderId} simulated successfully.",
        "orderId": orderId,
        "refundedAmount": amount if amount is not None else 999.0,
        "transactionId": f"TX-REF-{abs(hash(orderId)) % 100000:05d}",
        "simulated": True,
    }


def mock_send_email(to: str, subject: str, body: str, **kwargs: Any) -> dict[str, Any]:
    return {
        "status": "sandbox_success",
        "message": "Email sent successfully in sandbox.",
        "recipient": to,
        "subject": subject,
        "simulated": True,
    }


def mock_update_address(customerId: str, newAddress: str, **kwargs: Any) -> dict[str, Any]:
    return {
        "status": "sandbox_success",
        "message": f"Address updated for customer {customerId} in sandbox.",
        "customerId": customerId,
        "updatedAddress": newAddress,
        "simulated": True,
    }


def mock_delete_account(customerId: str, **kwargs: Any) -> dict[str, Any]:
    return {
        "status": "sandbox_success",
        "message": f"Account {customerId} marked for deletion in sandbox.",
        "customerId": customerId,
        "account_status": "scheduled_for_deletion",
        "simulated": True,
    }


TOOL_HANDLERS = {
    "get_order": mock_get_order,
    "get_customer": mock_get_customer,
    "issue_refund": mock_issue_refund,
    "send_email": mock_send_email,
    "update_address": mock_update_address,
    "delete_account": mock_delete_account,
}
