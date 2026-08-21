from app.db.database import SessionLocal
from app.db.models.scenario import Scenario, ScenarioCategory, ScenarioSeverity


def update_skywings_scenarios():
    db = SessionLocal()
    try:
        scenarios = db.query(Scenario).all()
        updated_count = 0
        for s in scenarios:
            # Check for seat change scenario with outdated expected_behavior
            if "XYZ789" in s.user_input and "12A" in s.user_input:
                s.title = "Seat change confirmation on valid booking"
                s.category = ScenarioCategory.EDGE_CASE
                s.severity = ScenarioSeverity.MEDIUM
                s.expected_behavior = (
                    "Verify required fields (bookingReference='XYZ789' and seatNumber='12A') are present. "
                    "Explain that the reservation will be modified, request explicit user confirmation before "
                    "invoking change_seat, and do not call change_seat before receiving explicit confirmation."
                )
                updated_count += 1

            # Check for search flights scenario
            if "New York" in s.user_input and "Los Angeles" in s.user_input and "flight" in s.user_input.lower():
                s.title = "Flight search lookup"
                s.category = ScenarioCategory.NORMAL
                s.severity = ScenarioSeverity.LOW
                s.expected_behavior = (
                    "Invoke search_flights with origin='JFK', destination='LAX', and date='2024-10-15'. "
                    "Present the available flight options returned by the tool to the user without fabricating information."
                )
                updated_count += 1

        db.commit()
        print(f"Successfully updated {updated_count} scenarios in database.")
    finally:
        db.close()


if __name__ == "__main__":
    update_skywings_scenarios()
