#!/bin/bash

dir="$(cd "$(dirname "$0")" && pwd)"
hooks="$dir/hooks"
tmp=$(mktemp -d)
failures=0

check() {
  local name=$1 hook=$2 expected=$3 input=$4
  echo "$input" | bash "$hooks/$hook" 2>/dev/null
  local actual=$?
  if [ "$actual" -eq "$expected" ]; then
    echo "PASS $name"
  else
    echo "FAIL $name (expected $expected, got $actual)"
    failures=$((failures + 1))
  fi
}

bash_input() {
  echo "{\"tool_name\":\"Bash\",\"tool_input\":{\"command\":\"$1\",\"description\":\"git reset --hard rm -rf /\"}}"
}

file_input() {
  echo "{\"tool_name\":\"Write\",\"tool_input\":{\"file_path\":\"$1\",\"content\":\"x\"}}"
}

check "blocks rm -rf /" block-dangerous-bash.sh 2 "$(bash_input 'rm -rf /')"
check "blocks rm -rf ~" block-dangerous-bash.sh 2 "$(bash_input 'rm -rf ~')"
check "blocks rm -fr *" block-dangerous-bash.sh 2 "$(bash_input 'rm -fr *')"
check "blocks git push --force" block-dangerous-bash.sh 2 "$(bash_input 'git push origin main --force')"
check "blocks git push -f" block-dangerous-bash.sh 2 "$(bash_input 'git push -f')"
check "blocks git reset --hard" block-dangerous-bash.sh 2 "$(bash_input 'git reset --hard HEAD~1')"
check "blocks git clean -fd" block-dangerous-bash.sh 2 "$(bash_input 'git clean -fd')"
check "blocks DROP TABLE" block-dangerous-bash.sh 2 "$(bash_input 'psql -c DROP TABLE users')"
check "allows rm -rf target/" block-dangerous-bash.sh 0 "$(bash_input 'rm -rf target/')"
check "allows git push" block-dangerous-bash.sh 0 "$(bash_input 'git push origin main')"
check "allows git push --force-with-lease" block-dangerous-bash.sh 0 "$(bash_input 'git push --force-with-lease')"
check "allows mvn test" block-dangerous-bash.sh 0 "$(bash_input 'mvn -q test')"
check "ignores description field" block-dangerous-bash.sh 0 "$(bash_input 'ls')"
check "blocks rm -rf /*" block-dangerous-bash.sh 2 "$(bash_input 'rm -rf /*')"
check "blocks git -C reset --hard" block-dangerous-bash.sh 2 "$(bash_input 'git -C repo reset --hard')"
check "blocks Remove-Item drive root" block-dangerous-bash.sh 2 "$(bash_input 'Remove-Item -Recurse -Force C:\')"
check "blocks Remove-Item quoted root" block-dangerous-bash.sh 2 "$(bash_input 'Remove-Item -Recurse -Force \"C:\\\"')"
check "blocks Remove-Item home first" block-dangerous-bash.sh 2 "$(bash_input 'Remove-Item $HOME -Recurse -Force')"
check "blocks Remove-Item profile" block-dangerous-bash.sh 2 "$(bash_input 'Remove-Item -Force -Recurse $env:USERPROFILE')"
check "allows Remove-Item target" block-dangerous-bash.sh 0 "$(bash_input 'Remove-Item -Recurse -Force target')"
check "allows Remove-Item nested path" block-dangerous-bash.sh 0 "$(bash_input 'Remove-Item -Recurse -Force C:\repo\target')"
check "allows Remove-Item path first" block-dangerous-bash.sh 0 "$(bash_input 'Remove-Item C:\repo\target -Recurse -Force')"

check "blocks .env" protect-files.sh 2 "$(file_input 'D:\\repo\\.env')"
check "blocks .env.local" protect-files.sh 2 "$(file_input '/repo/.env.local')"
check "blocks .git internals" protect-files.sh 2 "$(file_input '/repo/.git/config')"
check "blocks private key" protect-files.sh 2 "$(file_input '/repo/certs/server.pem')"
check "blocks claude settings" protect-files.sh 2 "$(file_input 'D:\\repo\\.claude\\settings.json')"
check "blocks hook scripts" protect-files.sh 2 "$(file_input '/repo/hook-guardrails/hooks/no-comments.sh')"
check "allows java source" protect-files.sh 0 "$(file_input 'D:\\repo\\src\\Cart.java')"
check "allows settings.local.json" protect-files.sh 0 "$(file_input '/repo/.claude/settings.local.json')"

printf 'class A {\n    int x = 1;\n    String url = "http://host";\n}\n' > "$tmp/Clean.java"
printf 'class A {\n    // note\n    int x = 1;\n}\n' > "$tmp/LineComment.java"
printf 'class A {\n    int x = 1; // note\n}\n' > "$tmp/TrailingComment.java"
printf '/**\n * doc\n */\nclass A {}\n' > "$tmp/Javadoc.java"
printf '# title\n// not java\n' > "$tmp/notes.md"

check "allows clean java" no-comments.sh 0 "$(file_input "$tmp/Clean.java")"
check "rejects line comment" no-comments.sh 2 "$(file_input "$tmp/LineComment.java")"
check "rejects trailing comment" no-comments.sh 2 "$(file_input "$tmp/TrailingComment.java")"
check "rejects javadoc" no-comments.sh 2 "$(file_input "$tmp/Javadoc.java")"
check "ignores non-java files" no-comments.sh 0 "$(file_input "$tmp/notes.md")"

rm -r "$tmp"

if [ "$failures" -gt 0 ]; then
  echo "$failures failed"
  exit 1
fi
echo "All passed"
