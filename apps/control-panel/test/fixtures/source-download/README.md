# Synthetic finalized checkpoint fixture

`checkpoint.tar.zst` is a genuine Cloudflare Sandbox 1.0.0 DirectoryBackup,
created through the existing native ProjectSandbox checkpoint → local R2 gateway
on 2026-10-11. It contains only disposable synthetic source and Git history.
SDK source: tag `@cloudflare/sandbox@1.0.0`, commit
`f9e972a14123bef3b93e9bb337bab6e83419fe7e`; native image
`sha256:fa2270adce4216f21366a765906bca1e67e80bb028ea8f5b81a8039e091b6235`.

Compressed size: 17,738 bytes; SHA-256:
`eb81c21081bd0a0e0e6799661e381876f3dd37c2ee2926837b87483f96b6b91b`.
The root has `.git/`, `.gitignore`, `.env.example` (`hidden\n`), executable
`run.sh` (`#!/bin/sh\nprintf hello\n`, 0755), `link` → `nested/source.txt`,
`nested/source.txt` (`source\n`), `nested/asset.bin` (00 ff 01 80), and a PAX
path `nested/` + `long-` repeated 26 times + `.txt` (`long`). `.cache/cache`
and `ignored.txt` were deliberately present before capture and excluded by the
actual backup selection. Git recovery content must not enter the output ZIP.

Generation used one separately selected fixture in the existing native source
suite, with the real checkpoint and lease path. Its bounded R2 bytes were sent
to an owned loopback-only sink. The temporary capture test and sink were removed;
existing teardown verified three owned creations and zero residue. Exact retained
run evidence and costs are recorded in [Task 390](../../../../../tasks/390-browser-checkpoint-tar-to-zip.md).
Ordinary tests read this fixed fixture; they never start Docker or access R2.
Python's standard `zipfile` independently verifies output bytes/Unix attributes.
