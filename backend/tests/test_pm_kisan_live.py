"""Opt in with RUN_PM_KISAN_LIVE=1. Only synthetic replies that pass local checks reach Gemini."""

import os

import pytest

from backend.app.config import Settings
from backend.app.providers.gemini import GeminiClient


TAX = ("For these questions, family means you, your spouse and minor children. "
       "Did anyone in the family pay income tax last assessment year?")
LAND = "Did your family own this land on 1 February 2019?"
OFFICE = ("Has anyone in your family ever held a constitutional or political office, "
          "including as a minister, legislator, mayor or district panchayat chairperson?")
JOB = ("Leave out MTS, Class four and Group D jobs. Does anyone in the family work for, "
       "or have they retired from, government, a public enterprise, an autonomous government "
       "body or a regular local body post?")


@pytest.mark.skipif(os.getenv("RUN_PM_KISAN_LIVE") != "1", reason="Uses live Gemini quota")
@pytest.mark.parametrize(("questions", "transcript", "expected"), [
    pytest.param([TAX], "I did not pay income tax last assessment year.", {}, id="individual-only"),
    pytest.param([LAND], "We have owned two acres for a while, maybe since 2019.", {}, id="uncertain-date"),
    pytest.param([OFFICE, TAX], "No, no one has held political or constitutional office. I was wrong earlier, "
                 "my wife paid income tax last assessment year.", {0: False, 1: True}, id="correction"),
    pytest.param([TAX], "My wife paid income tax last assessment year and my wife did not pay "
                 "income tax last assessment year.", {}, id="contradiction"),
    pytest.param([JOB], "Only my wife worked for the government. She retired from a Group D job. "
                 "Nobody else had any such job.", {0: False}, id="group-d"),
    pytest.param([LAND, TAX], "Yes, our family owned the land in 2018 and still owns it. "
                 "My wife paid income tax last assessment year.", {0: True, 1: True}, id="multiple"),
])
def test_reply_evidence(questions, transcript, expected):
    client = GeminiClient.from_settings(Settings())
    assert client.interview_replies(transcript, questions) == expected
