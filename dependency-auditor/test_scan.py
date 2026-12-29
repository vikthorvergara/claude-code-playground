import tempfile
import unittest
from pathlib import Path

from scan import find_poms, fixed_in, is_stable, latest_stable, minimum_safe, read_pom, resolve, version_key

POM = """<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0">
    <modelVersion>4.0.0</modelVersion>
    <properties>
        <jackson.version>2.9.10</jackson.version>
    </properties>
    <dependencies>
        <dependency>
            <groupId>com.fasterxml.jackson.core</groupId>
            <artifactId>jackson-databind</artifactId>
            <version>${jackson.version}</version>
        </dependency>
        <dependency>
            <groupId>org.junit.jupiter</groupId>
            <artifactId>junit-jupiter</artifactId>
            <version>5.11.4</version>
            <scope>test</scope>
        </dependency>
        <dependency>
            <groupId>org.managed</groupId>
            <artifactId>no-version</artifactId>
        </dependency>
    </dependencies>
    <build>
        <plugins>
            <plugin>
                <artifactId>maven-surefire-plugin</artifactId>
                <version>3.5.2</version>
            </plugin>
        </plugins>
    </build>
</project>
"""


class ScanTest(unittest.TestCase):

    def test_reads_dependencies_and_plugins(self):
        with tempfile.TemporaryDirectory() as folder:
            pom = Path(folder) / "pom.xml"
            pom.write_text(POM)
            entries = read_pom(pom)
        self.assertEqual([e["artifact"] for e in entries], ["jackson-databind", "junit-jupiter", "maven-surefire-plugin"])
        self.assertEqual(entries[0]["version"], "2.9.10")
        self.assertEqual(entries[1]["scope"], "test")
        self.assertEqual(entries[2]["group"], "org.apache.maven.plugins")

    def test_leaves_unknown_properties_as_they_are(self):
        self.assertEqual(resolve("${missing}", {}), "${missing}")

    def test_finds_poms_but_skips_build_output(self):
        with tempfile.TemporaryDirectory() as folder:
            (Path(folder) / "app").mkdir()
            (Path(folder) / "app" / "pom.xml").write_text(POM)
            (Path(folder) / "app" / "target").mkdir()
            (Path(folder) / "app" / "target" / "pom.xml").write_text(POM)
            poms = find_poms(folder)
        self.assertEqual(len(poms), 1)

    def test_detects_unstable_versions(self):
        for version in ["6.2.0-M1", "3.0.0-RC2", "2.0.0-beta1", "1.0-SNAPSHOT", "4.0.0-alpha-3"]:
            self.assertFalse(is_stable(version), version)
        for version in ["5.11.4", "33.4.0-jre", "6.2.0.Final", "2.18.2"]:
            self.assertTrue(is_stable(version), version)

    def test_picks_highest_stable_version(self):
        self.assertEqual(latest_stable(["5.9.0", "5.11.4", "5.10.2", "6.0.0-M1"]), "5.11.4")
        self.assertIsNone(latest_stable(["1.0-M1"]))

    def test_keeps_the_same_flavor(self):
        versions = ["33.4.0-jre", "33.8.0-jre", "33.8.0-android", "34.0.0-android"]
        self.assertEqual(latest_stable(versions, "33.4.0-jre"), "33.8.0-jre")
        self.assertEqual(latest_stable(["1.9", "1.15.0", "2.0.0-jre"], "1.9"), "1.15.0")

    def test_finds_the_first_fix_after_the_current_version(self):
        vuln = {"affected": [{"ranges": [{"events": [{"introduced": "0"}, {"fixed": "2.3.1"}, {"introduced": "2.4"}, {"fixed": "2.12.2"}, {"fixed": "2.15.0"}]}]}]}
        self.assertEqual(fixed_in(vuln, "2.9.10"), "2.12.2")
        self.assertIsNone(fixed_in(vuln, "2.16.0"))

    def test_minimum_safe_is_the_highest_needed_fix(self):
        self.assertEqual(minimum_safe([{"fixed_in": "2.15.0"}, {"fixed_in": "2.17.1"}]), "2.17.1")
        self.assertEqual(minimum_safe([{"fixed_in": "2.15.0"}, {"fixed_in": None}]), "no fix for every issue")
        self.assertIsNone(minimum_safe([]))

    def test_fix_keeps_the_current_flavor(self):
        vuln = {"affected": [{"ranges": [{"events": [{"introduced": "0"}, {"fixed": "33.7.2-android"}]}]}]}
        self.assertEqual(fixed_in(vuln, "33.4.0-jre"), "33.7.2-jre")

    def test_compares_versions_numerically(self):
        self.assertLess(version_key("3.5.2"), version_key("3.10.0"))


if __name__ == "__main__":
    unittest.main()
