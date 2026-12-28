"""Check the listing against both app targets. Emit only allowlisted public assets."""
import argparse
import hashlib
import json
import plistlib
import re
import struct
import subprocess
import xml.etree.ElementTree as xml
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

MOBILE = Path(__file__).resolve().parent
ROOT = MOBILE.parent
LIST = MOBILE / "listing"
SITE = ROOT / "public"
APPLE = MOBILE / "ios/FinalArc"
WEB = "https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/"
ANDROID = "{http://schemas.android.com/apk/res/android}"


def read(path):
    return path.read_text(encoding="utf-8-sig")


def require(test, detail):
    if not test:
        raise ValueError(detail)


def check_text(entry):
    caps = {"title": 30, "subtitle": 30, "shortDescription": 80, "promotionalText": 170,
            "description": 4000, "keywords": 100, "reviewNotes": 4000, "releaseNotes": 500}
    for field, limit in caps.items():
        value = entry[field]
        count = len(value.encode() if field in {"keywords", "reviewNotes"} else value)
        require(value.strip() == value and 0 < count <= limit, f"Invalid {field} length {count}")
        require(not re.search(r"<[^>]*>|TODO|PLACEHOLDER", value), f"Unfinished {field}")
    require(len(entry["title"]) >= 2, "Apple app name")
    terms = entry["keywords"].lower().split(",")
    require(len(set(terms)) == len(terms) and min(map(len, terms)) >= 3, "Keyword list")
    require(entry["locale"] == "en-US", "Check locale mapping")
    for slug, page in (("marketing", ""), ("privacy", "privacy.html"), ("support", "support.html")):
        require(entry[slug + "Url"] == WEB + page, "Unexpected destination for " + slug)
    require(re.fullmatch(r"[^@ ]+@[^@ ]+\.[^@ ]+", entry["supportEmail"]), "Public email")
    for page in ("privacy.html", "support.html"):
        require("mailto:" + entry["supportEmail"] in read(SITE / page), "Support mismatch in " + page)


def check_targets(entry):
    version = entry["version"]
    build = str(entry["build"])
    app_id = entry["proposedId"]
    require("final-arc-v" + version + "'" in read(SITE / "sw.js"), "Cache version")
    require("V" + version + "<" in read(SITE / "app.js"), "Web badge")
    manifest = xml.parse(MOBILE / "android/AndroidManifest.xml").getroot()
    require(manifest.get("package") == app_id, "Android ID")
    require(manifest.get(ANDROID + "versionCode") == build, "Android version code")
    require(manifest.get(ANDROID + "versionName") == version, "Android release")
    require(int(manifest.find("uses-sdk").get(ANDROID + "targetSdkVersion")) >= 36, "Android SDK")
    require(manifest.find("application").get(ANDROID + "usesCleartextTraffic") == "false",
            "Reassess network disclosure")
    project = read(MOBILE / "ios/FinalArc.xcodeproj/project.pbxproj")
    for key, val in (("MARKETING_VERSION", version), ("CURRENT_PROJECT_VERSION", build),
                     ("PRODUCT_BUNDLE_IDENTIFIER", app_id)):
        require(project.count(f"{key} = {val};") >= 2, "Missing expected app setting " + key)
    require(plistlib.loads((APPLE / "Info.plist").read_bytes())["CFBundleDisplayName"] == entry["title"],
            "Apple display name")
    policy = plistlib.loads((APPLE / "PrivacyInfo.xcprivacy").read_bytes())
    require(not policy["NSPrivacyTracking"] and not policy["NSPrivacyTrackingDomains"], "Tracking changed")
    found = set()
    for row in policy["NSPrivacyCollectedDataTypes"]:
        found.add(row["NSPrivacyCollectedDataType"].removeprefix("NSPrivacyCollectedDataType"))
        require(row["NSPrivacyCollectedDataTypeLinked"] and not row["NSPrivacyCollectedDataTypeTracking"]
                and row["NSPrivacyCollectedDataTypePurposes"] == ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
                "Privacy worksheet must be updated")
    require(found == {"DeviceID", "Name", "GameplayContent", "ProductInteraction", "OtherDataTypes"},
            "Disclosures changed")


def dimensions(path, expected, limit=8 * 1024 * 1024):
    raw = path.read_bytes()
    require(raw.startswith(b"\x89PNG\r\n\x1a\n") and len(raw) <= limit, path.name)
    require(struct.unpack(">IIBB", raw[16:26]) == expected, "Wrong PNG size, depth or colour " + path.name)
    require(raw.endswith(b"IEND\xaeB\x60\x82"), "Incomplete PNG " + path.name)
    return raw


def packet(entry, draft):
    files = {name: (LIST / name).read_bytes() for name in ("Store.md", "Disclosures.md", "en-US.json")}
    fields = {
        "apple": ["title", "subtitle", "description", "keywords", "promotionalText", "marketingUrl",
                  "reviewNotes", "supportUrl", "privacyUrl", "releaseNotes"],
        "play": ["title", "shortDescription", "description", "supportEmail", "supportUrl",
                 "privacyUrl", "releaseNotes", "reviewNotes"]
    }
    for system, names in fields.items():
        for field in names:
            files[f"{system}/en-US/{field}.txt"] = entry[field].encode()
    files["apple/AppIcon.png"] = dimensions(APPLE / "Assets.xcassets/AppIcon.appiconset/AppIcon.png",
                                            (1024, 1024, 8, 2))
    files["play/icon.png"] = dimensions(LIST / "Play-icon.png", (512, 512, 8, 6), 1024 * 1024)
    files["play/feature.png"] = dimensions(LIST / "Play-feature.png", (1024, 500, 8, 2))
    capture = json.loads(read(LIST / "packaged-checks.json"))
    if not draft:
        require(capture["version"].splitlines()[-1] == "V" + entry["version"],
                "Refresh mobile/release.py for current captures")
        require(not capture["issues"] and not capture["unexpected"], "Packaged smoke tests failed")
    expected = {"Android": (1920, 1080), "iPhone": (2868, 1320), "iPad": (2752, 2064)}
    for platform, size in expected.items():
        shots = entry["assets"][platform]
        require(2 <= len(shots) <= (8 if platform == "Android" else 10), "Capture count")
        require(len({shot for shot, _ in shots}) == len(shots), "Duplicate screenshot")
        for index, (name, caption) in enumerate(shots, 1):
            require(re.fullmatch(platform + r"[\w-]+", name) and caption.strip(), "Capture entry")
            require([name, *size] in capture["screenshots"], "Unknown capture " + name)
            prefix = f"draft-screenshots/{platform}/{index:02}-{name}"
            files[prefix + ".png"] = dimensions(LIST / (name + ".png"), (*size, 8, 2))
            files[prefix + ".txt"] = caption.encode()
    return files


def live_check():
    # Use the same Node fetch client and byte comparison as the production audit.
    js = """
    import {readFileSync} from 'node:fs'
    const base=process.argv[1]
    for (const path of ['support.html','privacy.html','sw.js','app.js']) {
        let r=await fetch(base+path,{redirect:'manual',signal:AbortSignal.timeout(18000)})
        if ([301,302,307,308].includes(r.status)) {
            const dest=new URL(r.headers.get('location'),base)
            if (dest.href!==base+path.replace(/\.html$/,'')) throw Error('Unexpected redirect')
            r=await fetch(dest,{redirect:'error',signal:AbortSignal.timeout(18000)})
        }
        if (!r.ok || !readFileSync(path).equals(Buffer.from(await r.arrayBuffer())))
            throw Error('Live mismatch for '+path+' (HTTP '+r.status+')')
    }
    """
    subprocess.run(['node', '--input-type=module', '-e', js, WEB], cwd=SITE, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--draft", action="store_true", help="Allow earlier captures in local checks only")
    parser.add_argument("--live", action="store_true", help="GET the four public URLs and compare bytes")
    parser.add_argument("--package", action="store_true", help="Write a local metadata ZIP for console entry")
    args = parser.parse_args()
    require(not (args.draft and args.package), "Draft validation cannot export a package")
    entry = json.loads(read(LIST / "en-US.json"))
    check_text(entry)
    check_targets(entry)
    payload = packet(entry, args.draft)
    print("PASS", entry["version"], entry["build"], "text, ID, manifests, disclosure mapping and PNG specifications")
    if args.draft:
        print("DRAFT check only. Capture build version and packaged issues skipped.")
    if args.live:
        live_check()
        print("PASS public support, privacy, cache and client match this release")
    if args.package:
        output = ROOT.parent / ("FinalArc-Store" + entry["version"].split(".")[0] + ".zip")
        temporary = output.with_suffix(".partial.zip")
        manifest = "".join(f"{hashlib.sha256(data).hexdigest()}  {name}\n" for name, data in sorted(payload.items()))
        payload["SHA256SUMS.txt"] = manifest.encode()
        with ZipFile(temporary, "w", ZIP_DEFLATED) as package:
            for name, data in sorted(payload.items()):
                package.writestr(name, data)
        with ZipFile(temporary) as package:
            require(package.testzip() is None and len(package.namelist()) == len(payload), "ZIP integrity")
        temporary.replace(output)
        print("PASS", output.name, len(payload), "entries. No account access or store upload.")


if __name__ == "__main__":
    main()

