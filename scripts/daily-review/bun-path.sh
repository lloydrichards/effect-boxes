# Source in the checkout so child scripts and Codex use the repo's Bun version.
version=$(node -p 'require("./package.json").packageManager.split("@")[1]')
if [[ $(bun --version) != "$version" ]]; then
  bin=$(bunx "bun@$version" -e 'console.log(require("node:path").dirname(Bun.which("bun")))')
  export PATH="$bin:$PATH"
  [[ $(bun --version) == "$version" ]]
fi
