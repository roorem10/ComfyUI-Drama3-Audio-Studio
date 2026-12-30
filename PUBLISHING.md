# Publishing Drama 3 Audio Studio v1.1.0

## Prepare the source

1. Work from the root of this repository. Keep `__init__.py`, `web`, `extension` and the [README](README.md) directly in that root. Preserve hidden files, including `.github`, `.gitattributes` and `.gitignore`.
2. Keep the version consistent in `__init__.py`, `package.json`, `scripts/check_release.py`, `docs/UPSTREAM_VERSIONS.json`, the user interface and release documents.
3. Follow [CONTRIBUTING.md](CONTRIBUTING.md) to run the tests and build the ZIP. Refresh `RELEASE_MANIFEST.json` only after reviewing intentional changes. Inspect both the manifest diff and the final ZIP contents. Keep the generated `dist` directory outside the commit.
4. Use a signed commit for the reviewed source. Confirm the expected author, parent, tree and **Verified** badge on GitHub. Allow the **Studio checks** run for `main` to finish successfully.

## Publish the release

1. Create the tag `v1.1.0` on the verified commit. Stop if that tag already points elsewhere. Check that both the tag and branch runs succeeded on the same commit.
2. Prepare a stable GitHub release using [RELEASE_NOTES.md](RELEASE_NOTES.md) as its description. Attach `Drama3_Audio_Studio-v1.1.0.zip` and `SHA256SUMS.txt` from the same build. GitHub also creates source archives with different folder names and hashes.
3. Compare the uploaded asset sizes and SHA-256 digests to the local files. Publish after they match, then verify the live tag, release page and downloads.
4. Before archiving, retain a backup of the Git history and the two release assets. Consult [RELEASE_CHECKS.md](RELEASE_CHECKS.md) for the remaining live checks. A queued or skipped run leaves CI unconfirmed.

The frontend ZIP contains the installable `drama3_audio_studio` directory. Keep the separate engine, model weights, project files, recordings, saved voices and personal diagnostics out of the release.
