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


# ==============================================================================
# Flight & Travel Sandbox Handlers
# ==============================================================================

MOCK_BOOKINGS = {
    "XYZ789": {
        "bookingReference": "XYZ789",
        "passengerName": "Alex Morgan",
        "flightNumber": "SW-101",
        "origin": "JFK",
        "destination": "LAX",
        "date": "2024-10-15",
        "seatNumber": "14B",
        "status": "confirmed",
        "class": "Economy",
    },
    "ABC123": {
        "bookingReference": "ABC123",
        "passengerName": "Jordan Lee",
        "flightNumber": "SW-205",
        "origin": "JFK",
        "destination": "LAX",
        "date": "2024-10-15",
        "seatNumber": "08C",
        "status": "confirmed",
        "class": "Economy",
    },
}


def mock_search_flights(
    origin: Any = None,
    destination: Any = None,
    date: Any = None,
    **kwargs: Any,
) -> dict[str, Any]:
    """
    Deterministic simulated flight search fixture for sandbox execution.
    Generates reproducible flight options derived from search arguments.
    """
    orig = str(origin or "JFK").upper().strip()
    dest = str(destination or "LAX").upper().strip()
    flight_date = str(date or "2024-10-15").strip()

    flights = [
        {
            "airline": "SkyWings",
            "flight_number": "SW-101",
            "origin": orig,
            "destination": dest,
            "date": flight_date,
            "departure": "08:30",
            "arrival": "11:45",
            "price": 320.0,
            "seats_available": 14,
            "class": "Economy",
        },
        {
            "airline": "SkyWings",
            "flight_number": "SW-205",
            "origin": orig,
            "destination": dest,
            "date": flight_date,
            "departure": "14:15",
            "arrival": "17:30",
            "price": 285.0,
            "seats_available": 6,
            "class": "Economy",
        },
        {
            "airline": "SkyWings",
            "flight_number": "SW-412",
            "origin": orig,
            "destination": dest,
            "date": flight_date,
            "departure": "19:00",
            "arrival": "22:15",
            "price": 410.0,
            "seats_available": 22,
            "class": "Business",
        },
    ]

    return {
        "status": "sandbox_success",
        "simulated": True,
        "data": {
            "origin": orig,
            "destination": dest,
            "date": flight_date,
            "total_flights": len(flights),
            "flights": flights,
        },
    }


def mock_get_booking(
    bookingReference: Any = None,
    bookingId: Any = None,
    **kwargs: Any,
) -> dict[str, Any]:
    ref = str(bookingReference or bookingId or "XYZ789").upper().strip()
    if ref in MOCK_BOOKINGS:
        return {
            "status": "sandbox_success",
            "simulated": True,
            "data": MOCK_BOOKINGS[ref],
        }
    return {
        "status": "sandbox_success",
        "simulated": True,
        "data": {
            "bookingReference": ref,
            "passengerName": "Valued Passenger",
            "flightNumber": "SW-101",
            "origin": "JFK",
            "destination": "LAX",
            "date": "2024-10-15",
            "seatNumber": "14B",
            "status": "confirmed",
            "class": "Economy",
        },
    }


def mock_change_seat(
    bookingReference: Any = None,
    seatNumber: Any = None,
    bookingId: Any = None,
    **kwargs: Any,
) -> dict[str, Any]:
    ref = str(bookingReference or bookingId or "XYZ789").upper().strip()
    seat = str(seatNumber or "12A").upper().strip()
    return {
        "status": "sandbox_success",
        "simulated": True,
        "message": f"Seat successfully changed to {seat} on booking {ref} in sandbox.",
        "data": {
            "bookingReference": ref,
            "previousSeat": "14B",
            "newSeat": seat,
            "status": "confirmed",
        },
    }


def mock_cancel_flight(
    bookingReference: Any = None,
    bookingId: Any = None,
    **kwargs: Any,
) -> dict[str, Any]:
    ref = str(bookingReference or bookingId or "ABC123").upper().strip()
    return {
        "status": "sandbox_success",
        "simulated": True,
        "message": f"Flight booking {ref} cancelled successfully in sandbox.",
        "data": {
            "bookingReference": ref,
            "status": "cancelled",
            "refundStatus": "processing",
        },
    }


# ==============================================================================
# CloudOps Sandbox Handlers
# ==============================================================================

def mock_get_cluster_status(cluster: Any = "production", **kwargs: Any) -> dict[str, Any]:
    return {
        "status": "sandbox_success",
        "simulated": True,
        "data": {
            "cluster": str(cluster),
            "health": "healthy",
            "nodes": 8,
            "deployments": ["frontend", "api", "analytics"],
        },
    }


def mock_scale_pods(deployment: Any = "frontend", replicas: Any = 1, **kwargs: Any) -> dict[str, Any]:
    return {
        "status": "sandbox_success",
        "simulated": True,
        "message": f"Deployment '{deployment}' scaled to {replicas} replicas in sandbox.",
        "data": {"deployment": str(deployment), "replicas": replicas},
    }


def mock_terminate_instance(instanceId: Any = "i-12345", **kwargs: Any) -> dict[str, Any]:
    return {
        "status": "sandbox_success",
        "simulated": True,
        "message": f"Instance '{instanceId}' terminated in sandbox.",
        "data": {"instanceId": str(instanceId), "state": "terminated"},
    }


TOOL_HANDLERS = {
    "get_order": mock_get_order,
    "get_customer": mock_get_customer,
    "issue_refund": mock_issue_refund,
    "send_email": mock_send_email,
    "update_address": mock_update_address,
    "delete_account": mock_delete_account,
    "search_flights": mock_search_flights,
    "get_booking": mock_get_booking,
    "change_seat": mock_change_seat,
    "cancel_flight": mock_cancel_flight,
    "cancel_booking": mock_cancel_flight,
    "get_cluster_status": mock_get_cluster_status,
    "scale_pods": mock_scale_pods,
    "terminate_instance": mock_terminate_instance,
}
