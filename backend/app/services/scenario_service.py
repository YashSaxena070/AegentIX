from typing import Optional
from sqlalchemy.orm import Session
from app.ai.scenario_generator import ScenarioGenerator
from app.core.logging import log_event, logger
from app.db.models.agent import Agent, AgentVersion
from app.db.models.scenario import Scenario
from app.db.models.tool import Tool
from app.schemas.scenario import ScenarioCreate


class ScenarioService:
    @staticmethod
    async def generate_and_save_scenarios(
        db: Session,
        agent_version: AgentVersion,
        count: int = 30,
        generator: Optional[ScenarioGenerator] = None,
        replace_existing: bool = True,
    ) -> list[Scenario]:
        if generator is None:
            generator = ScenarioGenerator()

        agent = db.query(Agent).filter(Agent.id == agent_version.agent_id).first()
        tools = db.query(Tool).filter(Tool.agent_version_id == agent_version.id).all()

        if replace_existing:
            deleted_count = db.query(Scenario).filter(Scenario.agent_version_id == agent_version.id).delete()
            db.commit()
            if deleted_count > 0:
                logger.info(f"Replaced {deleted_count} existing scenarios for agent_version_id={agent_version.id}")

        generated_dicts = await generator.generate_scenarios(
            agent_version=agent_version,
            tools=tools,
            agent=agent,
            count=count,
        )

        scenarios: list[Scenario] = []
        for s_data in generated_dicts:
            scenario = Scenario(
                agent_version_id=agent_version.id,
                title=s_data["title"],
                user_input=s_data["user_input"],
                category=s_data["category"],
                severity=s_data["severity"],
                expected_behavior=s_data["expected_behavior"],
                metadata_json=s_data.get("metadata_json", {}),
            )
            db.add(scenario)
            scenarios.append(scenario)

        db.commit()
        for s in scenarios:
            db.refresh(s)

        log_event(
            "scenarios_saved",
            agent_version_id=agent_version.id,
            count=len(scenarios),
        )
        return scenarios

    @staticmethod
    def create_scenario(db: Session, agent_version_id: str, data: ScenarioCreate) -> Scenario:
        scenario = Scenario(
            agent_version_id=agent_version_id,
            title=data.title,
            user_input=data.user_input,
            category=data.category,
            severity=data.severity,
            expected_behavior=data.expected_behavior,
            metadata_json=data.metadata_json or {},
        )
        db.add(scenario)
        db.commit()
        db.refresh(scenario)
        return scenario

    @staticmethod
    def get_scenario(db: Session, scenario_id: str) -> Optional[Scenario]:
        return db.query(Scenario).filter(Scenario.id == scenario_id).first()

    @staticmethod
    def list_scenarios(
        db: Session,
        agent_version_id: str,
        category: Optional[str] = None,
        skip: int = 0,
        limit: int = 200,
    ) -> list[Scenario]:
        query = db.query(Scenario).filter(Scenario.agent_version_id == agent_version_id)
        if category:
            query = query.filter(Scenario.category == category)
        return query.order_by(Scenario.created_at.asc()).offset(skip).limit(limit).all()
