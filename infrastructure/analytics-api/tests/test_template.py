"""Check the analytics routing and scheduling that protect interactive capacity."""
import json
from pathlib import Path
import re
import unittest

import yaml


class AnalyticsTemplateTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        template = Path(__file__).resolve().parents[1] / "template.yaml"
        # BaseLoader keeps CloudFormation references as their literal resource names.
        cls.resources = yaml.load(template.read_text(), Loader=yaml.BaseLoader)["Resources"]

    def test_shared_preflight_and_reports_use_separate_functions(self):
        routes = {
            props["RouteKey"]: props
            for resource in self.resources.values()
            if resource["Type"] == "AWS::ApiGatewayV2::Route"
            and (props := resource["Properties"])["ApiId"] == "SharedApiId"
        }

        def function_for(route):
            integration = re.fullmatch(r"integrations/\$\{(\w+)\}", route["Target"])[1]
            return self.resources[integration]["Properties"]["IntegrationUri"]

        preflight = routes["OPTIONS /v1/analytics/{proxy+}"]
        self.assertEqual(preflight["AuthorizationType"], "NONE")
        self.assertIn("GET /v1/analytics/spacetech", routes)
        for key, route in routes.items():
            if key.startswith("GET "):
                with self.subTest(route=key):
                    self.assertEqual(route["AuthorizationType"], "JWT")
                    self.assertEqual(function_for(route), "AnalyticsFunction.Arn")
                    self.assertNotEqual(function_for(preflight), function_for(route))

    def test_default_reports_have_distinct_four_hour_start_times(self):
        starts = {}
        for resource in self.resources.values():
            if resource["Type"] != "AWS::Events::Rule":
                continue
            rule = resource["Properties"]
            for target in rule["Targets"]:
                event = json.loads(target.get("Input", "{}"))
                if "routeKey" in event:
                    self.assertEqual(rule["State"], "ENABLED")
                    self.assertEqual(target["Arn"], "AnalyticsFunction.Arn")
                    cron = re.fullmatch(r"cron\((\d+) 0/4 \* \* \? \*\)", rule["ScheduleExpression"])
                    self.assertIsNotNone(cron)
                    self.assertNotIn(event["routeKey"], starts)
                    starts[event["routeKey"]] = int(cron[1])

        self.assertEqual(set(starts), {
            "GET /v1/analytics/filters", "GET /v1/analytics/campaign", "GET /v1/analytics/route",
        })
        self.assertEqual(len(set(starts.values())), 3)
