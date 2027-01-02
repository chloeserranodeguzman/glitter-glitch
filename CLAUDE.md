# Glitter Glitch

A music visualizer in plain JavaScript, WebGL and three.js, with no build step. Live at https://chloeserranodeguzman.github.io/glitter-glitch/. **Pushing to `main` publishes it.** This repository is public.

The README's "How it works" table says what each file does.

## Run it

`npx http-server`, then open the address it prints. `npm test` checks the rules, with a coverage floor, and does what a visitor does in Chrome at laptop and phone size. Run `npm ci` once to get its tools. After a change, look at the page:

- with **Play the beat**, and with a file of your own
- in a small window, where only the main buttons show
- with reduced motion on: a still picture after Start, until something is pressed
- with `npm run flashes`, when something changed that lights the wall. Fast flashes can give people a seizure. It takes some minutes and gives the same kind of answer on a slow computer
- inside the portfolio, if messages between the two pages changed

## Never

- Upload or record sound. Files stay on the device. The one exception is the Record button, a test that stays hidden behind `?record`: it saves a video with your song on the device. Don't show it to everyone before this rule and `docs/requirements.md` are changed.
- Change the messages described under "Use it with your own music" without changing the portfolio too. It depends on them.
- Put anything private in this repository.

## How code is written here

1. **One job per file.** `rules.js` works things out, `audio.js` turns sound into levels, `visuals.js` and `air.js` draw them, and `app.js` handles buttons. Drawing code never reads the sound directly.
2. **Each value lives in one place.** Search before adding a number or colour that may already exist.
3. **A calculation that could go wrong unseen gets a test**, such as finding the beat. Looks are checked by eye.
4. **It must keep up on a phone.** Quality drops when frames are late. Don't get around that.

## Before a push

`sh .githooks/check` runs everything that has to pass. Every script can be read, and `npm test` passes, with no accessibility problems. It also runs by itself before each push once this has been done in a copy of the project:

```bash
git config core.hooksPath .githooks
```

The hook tests what is committed, in a clean copy when the folder has other changes. A version that passed is not tested again, and only one check runs at a time on this computer. To test before the push, commit and run `sh .githooks/run-check`: the push then goes straight through.

After the push, the pull request shows "Mac check" on GitHub. A commit made on GitHub, such as with "Update branch", has none until you run `git fetch` and `sh .githooks/tell-github <commit>`.

`mac/install.sh` is the same in Cratebender, Flowstate, Glitter Glitch and Portfolio, and each app's own settings are in its Update file. Change it in the `crate-bender` repository first, then run `sh mac/shared.sh copy` here. The check before a push says when the copy is behind. To try the installer without touching the app you use: `TRY_IN="$(mktemp -d)" "./Update Glitter Glitch.command" --local`.

Tests that fail at random:

- A bug fix starts with a test that fails without it.
- A new browser test passes 10 times in a row before its pull request is merged.
- Wait for the thing itself, not for a number of seconds. `until` and `frames` in `tests/page.test.mjs` help.
- A failure that goes away by itself gets a task, with what it said. Don't just run it again: the page may really be at fault.
- Every run of the check is written down in `~/.project-checks.log`: when, which project and version, passed or failed, how many seconds, and what failed. `cut -f2,4 ~/.project-checks.log | sort | uniq -c` counts them.

`run-check`, `tell-github` and `pre-push` in `.githooks` are the same in every project. Don't change them only here.

If it fails, fix the cause. Don't push with `--no-verify`, and don't loosen a test to make it pass.
