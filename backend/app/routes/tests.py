from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app import operations, testgen, usage
from app.db import get_db
from app.deps import current_user, get_own_agent
from app.llm import LLMError, ProviderLimited
from app.privacy import mask
from app.models import TestCase, User
from app.schemas import GenerateIn, ImportIn, TestIn, TestOut
from app.usage import Meter

router = APIRouter(tags=["Tests"])


def get_own_test(db: Session, user: User, test_id: str) -> TestCase:
    test = db.get(TestCase, test_id)
    if not test or test.archived:
        raise HTTPException(404, "Test not found")
    get_own_agent(db, user, test.agent_id)
    return test


@router.get("/agents/{agent_id}/tests", response_model=list[TestOut])
def list_tests(agent_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [t for t in get_own_agent(db, user, agent_id).tests if not t.archived]


@router.post("/agents/{agent_id}/tests", response_model=TestOut, status_code=201)
def create_test(agent_id: str, body: TestIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    agent = get_own_agent(db, user, agent_id)
    test = TestCase(agent_id=agent.id, source="manual", **body.model_dump(exclude_none=True))
    db.add(test)
    db.commit()
    return test


@router.post("/agents/{agent_id}/tests/generate", response_model=list[TestOut], status_code=201)
async def generate_tests(agent_id: str, body: GenerateIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    agent = get_own_agent(db, user, agent_id)
    latest_version = agent.versions[-1] if agent.versions else None
    try:
        usage.check_can_write_tests(db, user.id)
        meter = Meter(user.id, "test_generation", agent.id, use_cache=False)
        db.commit()  # Release the connection while waiting for the model or a cooldown.
        drafts = await testgen.generate_tests(agent, latest_version, body.count, body.categories, meter)
    except ProviderLimited as e:
        raise HTTPException(429, str(e), headers={"Retry-After": str(e.retry_after)}) from e
    except usage.LimitReached as e:
        raise HTTPException(429, str(e))
    except LLMError as e:
        raise HTTPException(503, str(e))
    except Exception as e:
        operations.report_exception('tests.generate', e)
        raise HTTPException(502, "Could not generate tests. Try again later.") from e

    tests = [TestCase(agent_id=agent.id, source="generated", **draft) for draft in drafts]
    db.add_all(tests)
    db.commit()
    return tests


@router.post("/agents/{agent_id}/tests/import", response_model=TestOut, status_code=201)
async def import_conversation(agent_id: str, body: ImportIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Turns a real conversation that went wrong into a regression test."""
    agent = get_own_agent(db, user, agent_id)
    steps = testgen.parse_conversation(mask(body.conversation))
    if not any(s["role"] == "user" for s in steps):
        raise HTTPException(422, 'Start each message with who said it, like "User: ..." and "Agent: ...".')
    try:
        usage.check_can_write_tests(db, user.id)
        db.commit()
        draft = await testgen.draft_test_from_conversation(agent, steps, mask(body.problem), Meter(user.id, "test_import", agent.id))
    except ProviderLimited as e:
        raise HTTPException(429, str(e), headers={"Retry-After": str(e.retry_after)}) from e
    except usage.LimitReached as e:
        raise HTTPException(429, str(e))
    except LLMError as e:
        raise HTTPException(503, str(e))

    test = TestCase(agent_id=agent.id, source="imported", **draft)
    db.add(test)
    db.commit()
    return test


@router.put("/tests/{test_id}", response_model=TestOut)
def update_test(test_id: str, body: TestIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    test = get_own_test(db, user, test_id)
    for field, value in body.model_dump().items():
        setattr(test, field, value if field != "scenario" else value or {})
    db.commit()
    return test


@router.delete("/tests/{test_id}", status_code=204)
def delete_test(test_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    test = get_own_test(db, user, test_id)
    test.archived = True
    test.enabled = False
    db.commit()
