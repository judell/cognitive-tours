# Test fixture: a frozen copy of the Bram Studio map

This folder is test data. It isn't a live map. The viewer tests in `declare/tests/` open it with `?map=fixture`, and `declare/tests/routes.mjs` copies it as its scratch map. Don't edit it as a map: the tests rely on its diagrams, doors, appearances and the 16-stop tour "The transcription pipeline".

The real map lives in its home repo, [judell/bram-studio](https://github.com/judell/bram-studio) at `maps/studio/`. View it at `https://judell.github.io/cognitive-tours/?repo=judell/bram-studio&map=studio`, and edit it with `node server.mjs --map ../bram-studio/maps/studio` (see `docs/agent/operations.md`).

It was copied from that map on Dec 13 2026, when its content was still early scratch material. It isn't an explanation of Bram Studio to rely on. The real map will move on, and this copy shouldn't follow it: nothing in `bram-studio` refers to it. The viewer only reads maps from under `maps/`, which is why it's here and not under `declare/tests/`.
