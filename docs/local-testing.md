# Local testing

```bash
npm test
```

The tests do not need Phaser installed. They check the host wrapper with a stand-in `window.Blazium`, and the offline path when that object is missing.

CI also installs Phaser 3.90.0 and 4.2.1 before the same tests, so a peer-dependency break fails the build.
