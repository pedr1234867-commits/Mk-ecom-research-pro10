# Android APK build workflow (disabled)

GitHub blocks pushing files inside `.github/workflows/` unless the Personal Access Token
has the **`workflow`** scope. To enable automatic Android APK builds:

1. Move this file back:
   `mkdir -p .github/workflows && git mv .github/workflows-disabled/build-android-apk.yml .github/workflows/`
2. Commit + push with a token that has **`repo` + `workflow`** scopes
   (or add the file through github.com → Add file → Create new file).

Everything else (web app, Vercel deploy, API server) works without this workflow.
