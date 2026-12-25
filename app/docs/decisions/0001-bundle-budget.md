# 0001: Initial bundle budget (open, needs the owner)

The budget stays at the specification's 750 kB warning and 900 kB error. The production build is
1.22 MB raw (229 kB transferred) and **fails**.

Cause: `@ionic/angular` re-exports every component from one entry, so the bundler puts every
component used on any page into the start-up bundle. About 850 kB is `@ionic/core`. The
specification's 709 kB figure was a shell without inputs, selects or textareas.

Options:

1. Raise the budget to 1.25 MB warning and 1.35 MB error.
2. Switch to `@ionic/angular/lazy`, which loads components on demand. This goes against the
   specification's import rule, and its effect on size here is not measured.
3. Replace some Ionic form controls with native elements. This goes against "Ionic first".

After the redesign and the supplier, cart, quote and order screens: 1.29 MB raw, 239 kB
transferred. The budget is unchanged and still fails.
