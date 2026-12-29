import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

NS = {"m": "http://maven.apache.org/POM/4.0.0"}
UNSTABLE = re.compile(r"(alpha|beta|rc|cr|m\d+|milestone|preview|snapshot|ea)", re.IGNORECASE)
SKIP_DIRS = {"target", ".git", ".worktrees", "node_modules"}


def find_poms(root):
    return sorted(p for p in Path(root).rglob("pom.xml") if not SKIP_DIRS & set(p.parts))


def text(element, tag):
    found = element.find(f"m:{tag}", NS)
    return found.text.strip() if found is not None and found.text else None


def resolve(value, properties):
    if value is None:
        return None
    return re.sub(r"\$\{([^}]+)\}", lambda m: properties.get(m.group(1), m.group(0)), value)


def read_pom(path):
    project = ET.parse(path).getroot()
    properties = {}
    props = project.find("m:properties", NS)
    if props is not None:
        for prop in props:
            properties[prop.tag.split("}")[1]] = (prop.text or "").strip()
    entries = []
    for kind, xpath, default_group in [
        ("dependency", "m:dependencies/m:dependency", None),
        ("plugin", "m:build/m:plugins/m:plugin", "org.apache.maven.plugins"),
    ]:
        for element in project.findall(xpath, NS):
            version = resolve(text(element, "version"), properties)
            if not version:
                continue
            entries.append({
                "kind": kind,
                "group": text(element, "groupId") or default_group,
                "artifact": text(element, "artifactId"),
                "version": version,
                "scope": text(element, "scope") or ("build" if kind == "plugin" else "compile"),
            })
    return entries


def version_key(version):
    return [int(part) if part.isdigit() else -1 for part in re.split(r"[.\-]", version)]


def is_stable(version):
    return not UNSTABLE.search(version.replace(".Final", ""))


def flavor(version):
    match = re.search(r"-([a-z]+)$", version, re.IGNORECASE)
    return match.group(1).lower() if match else ""


def latest_stable(versions, current=""):
    stable = [v for v in versions if is_stable(v) and flavor(v) == flavor(current)]
    return max(stable, key=version_key) if stable else None


def fetch(url, data=None):
    request = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json", "User-Agent": "dependency-auditor"})
    with urllib.request.urlopen(request, timeout=20) as response:
        return response.read()


def central_versions(group, artifact):
    url = f"https://repo1.maven.org/maven2/{group.replace('.', '/')}/{artifact}/maven-metadata.xml"
    root = ET.fromstring(fetch(url))
    return [v.text for v in root.findall("versioning/versions/version")]


def same_flavor(version, current):
    base = re.sub(r"-[a-z]+$", "", version, flags=re.IGNORECASE)
    return f"{base}-{flavor(current)}" if flavor(current) else base


def fixed_in(vuln, current):
    fixes = [
        same_flavor(event["fixed"], current)
        for affected in vuln.get("affected", [])
        for range_ in affected.get("ranges", [])
        for event in range_.get("events", [])
        if "fixed" in event and version_key(event["fixed"]) > version_key(current)
    ]
    return min(fixes, key=version_key) if fixes else None


def minimum_safe(vulns):
    fixes = [v["fixed_in"] for v in vulns if v["fixed_in"]]
    if not fixes:
        return None
    if any(v["fixed_in"] is None for v in vulns):
        return "no fix for every issue"
    return max(fixes, key=version_key)


def vulnerabilities(group, artifact, version):
    body = json.dumps({"package": {"name": f"{group}:{artifact}", "ecosystem": "Maven"}, "version": version}).encode()
    vulns = json.loads(fetch("https://api.osv.dev/v1/query", body)).get("vulns", [])
    return [
        {
            "id": next((a for a in v.get("aliases", []) if a.startswith("CVE-")), v["id"]),
            "severity": v.get("database_specific", {}).get("severity", "UNKNOWN"),
            "fixed_in": fixed_in(v, version),
            "summary": v.get("summary", "")[:100],
        }
        for v in vulns
    ]


def audit(entry):
    try:
        latest = latest_stable(central_versions(entry["group"], entry["artifact"]), entry["version"])
    except Exception as error:
        latest = f"lookup failed: {error}"
    try:
        vulns = vulnerabilities(entry["group"], entry["artifact"], entry["version"])
    except Exception as error:
        vulns = [{"id": "lookup failed", "severity": "UNKNOWN", "fixed_in": None, "summary": str(error)}]
    return {**entry, "latest": latest, "minimum_safe": minimum_safe(vulns), "vulnerabilities": vulns}


def main():
    root = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
    report = []
    for pom in find_poms(root):
        report.append({"pom": pom.relative_to(root).as_posix(), "entries": [audit(e) for e in read_pom(pom)]})
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
