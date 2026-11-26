# Kenney Animated Characters

The classroom's students (the 3D prototype), on one body from Kenney's **Animated Characters
Protagonists** (https://kenney.nl/assets/animated-characters-1), identical in **Survivors**
(https://kenney.nl/assets/animated-characters-2): the packs' `characterMedium.fbx` and its idle
animation, kept in `source/` as `character.fbx` and `idle.fbx`.

The app loads them packed into one file, `student.glb`: the body, its skeleton and its clips.
Kenney's mitten hands are replaced with hands of Matko's own, with separate fingers: a palm, four
three-jointed fingers and a two-jointed thumb, on new finger bones (`*HandMiddle*`, `*HandRing*`,
`*HandPinky*`; Kenney's finger chain is the index finger, all shortened). They take their colour from
one point of each outfit texture (930, 220): skin, or the bot's black glove.

- `idle`: Kenney's idle, moved onto the body's skeleton in Blender.
- Matko's own, keyframed by hand in Blender (Mixamo clips served only as a reference for the
  timing and poses; none of their keyframes are used):
  - `point`: points ahead and up, 3 s.
  - `disapprove`: the course boy wags his index finger and shakes his head at what the bot
    says, 4 s.
  - `clap`: claps in front of his chest, 5 s; the app stands him up for it and sits him back down.
  - `sit-crossed`: the course bot rests cross-legged, turned to the boy, breathing; a 4 s loop.
  - `talk`: the bot, cross-legged, chats with the boy, 6 s.

Their source is `source/student.blend` (scene "Matko classroom clips", with a stand-in bench).
To change a clip, edit it there, then export `student.glb` from Blender as glTF binary with the
body and its skeleton selected: animations as actions, not sampled (each clip keeps only the bones
it keys), no materials (the app puts on the outfit).

The students are Matko's personas (course boy, girl and bot, as in `src/assets/course-*.png`),
each an outfit texture in `skins/`. The course monster is round like its avatar: its own body,
`monster.glb` (made in Blender, in the same `source/student.blend`, collection "Monster"), on the
same skeleton with shorter limbs and the shoulders at its sides; every bone keeps Kenney's rest
orientation, so it plays the same clips from `student.glb`. Matko's own, CC0.

- `courseBoy.png`, `courseGirl.png`, `courseBot.png`: made by
  `scripts/classroom-outfits.mjs` from Kenney's skater outfits in `skins/source/`
  (`skaterMaleA.svg`, `skaterFemaleA.svg`), with colours swapped and each persona's features
  drawn over the face and shirt. Run it again after changing a recipe.
- Shapes the body doesn't have (the girl's ponytail, the bot's antenna and ear discs) are 3D
  parts on the head bone, `src/components/classroom/persona-parts.ts`.

License: CC0 1.0 (public domain) for both packs, see `License.txt`; the outfits, `student.glb` and
its clips made from them are Matko's, under the same terms. Credit isn't required; Matko credits
Kenney anyway.

Sitting, waving, nodding and cheering are posed in code on the rig's bones
(`src/components/classroom/student.tsx`), over the clips.
