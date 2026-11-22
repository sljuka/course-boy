# Kenney Animated Characters

The classroom's students (the 3D prototype), on one body from Kenney's **Animated Characters
Protagonists** (https://kenney.nl/assets/animated-characters-1), identical in **Survivors**
(https://kenney.nl/assets/animated-characters-2): `character.fbx` (the packs' `characterMedium.fbx`)
and its idle animation (`idle.fbx`).

The students are Matko's personas (course boy, girl and bot, as in `src/assets/course-*.png`;
the course monster is round, a body of its own in `src/components/classroom/round-monster.tsx`),
each an outfit texture in `skins/`:

- `courseBoy.png`, `courseGirl.png`, `courseBot.png`: made by
  `scripts/classroom-outfits.mjs` from Kenney's skater outfits in `skins/source/`
  (`skaterMaleA.svg`, `skaterFemaleA.svg`), with colours swapped and each persona's features
  drawn over the face and shirt. Run it again after changing a recipe.
- Shapes the body doesn't have (the girl's ponytail, the bot's antenna and ear discs) are 3D
  parts on the head bone, `src/components/classroom/persona-parts.ts`.

License: CC0 1.0 (public domain) for both packs, see `License.txt`; the outfits made from them are
Matko's, under the same terms. Credit isn't required; Matko credits Kenney anyway.

Sitting, waving, nodding and cheering are posed in code on the rig's bones
(`src/components/classroom/student.tsx`); the idle clip moves the rest.
