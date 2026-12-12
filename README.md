# MouldLab

Injection moulding simulator (polymers, blends, composites, thermosets, rubber, ceramic and metal powders), materials explorer,
team profiles with likes, careers page with CV upload, and an admin panel. Pure static site: no build step, no server.

## Run on your computer
Open `index.html` in a browser. (Some features, such as loading `data/site.json`, work best through a local server:
`python3 -m http.server 8000` then open http://localhost:8000.)

## Publish on GitHub Pages
1. Sign in at github.com and click **New repository**. Name it, for example, `mouldlab`. Choose **Public**. Create it.
2. Upload the project: on the repository page choose **Add file, Upload files**, drag in the CONTENTS of this folder
   (`index.html`, `config.js`, `.nojekyll`, and the folders `css`, `js`, `images`, `data`), then **Commit changes**.
   (Or with git: `git init`, `git add .`, `git commit -m "MouldLab"`, `git branch -M main`,
   `git remote add origin https://github.com/YOUR-NAME/mouldlab.git`, `git push -u origin main`.)
3. Open **Settings, Pages**. Under *Build and deployment* choose **Deploy from a branch**, branch **main**, folder **/ (root)**, **Save**.
4. After a minute the site is live at `https://YOUR-NAME.github.io/mouldlab/`.
5. Optional custom domain: Settings, Pages, Custom domain.

## Edit your content
- Team, organisation text and jobs live in `data/site.json`. Log in at `#admin`, edit, then **Data, Export site.json**, and replace
  `data/site.json` in the repository. Commit. Everyone then sees the update.
- `config.js`: set `applyEndpoint` to a form-service URL (for example Formspree) so CV applications reach you from any visitor.
  `maxCvMB` limits the CV size.

## Limits you should know (static hosting)
- No server. Without `applyEndpoint`, applications, likes, dislikes, admin edits and the admin password stay in the visitor's own browser.
- Login `admin` / `admin` is a convenience, not security: the check runs in the browser and anyone can read the code.
  Do not use this panel to protect private data. For real accounts and a shared database use a backend (Supabase, Firebase).
- Model values are family-typical literature data, not supplier datasheets. Validate with your own experiments before design decisions.

## Advanced solver page (solver.html)
- Machine, hopper/barrel/nozzle, sprue/runner, cooling channels and part geometry are all inputs, with live dimensioned drawings.
- Every optional input has an include switch; excluded inputs have no effect (no worst-case assumption). The input report lists what was used.
- Composition: one material, a blend, a composite or a feedstock, with a miscibility check.
- Your own materials: add by form, JSON/CSV file, or fit viscosity data from a paper. They are stored in the visitor's browser (localStorage).
- The solver is a 2.5D mid-plane model, not full 3D finite elements. Velocity and shear-rate curves show shape only.
