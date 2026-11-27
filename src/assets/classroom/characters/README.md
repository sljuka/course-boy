# Classroom characters

The classroom's students (the 3D prototype): Matko's four personas, each its own body on one
shared skeleton, the classroom's standard, so every clip plays on every body.

- `course-boy.glb`, `course-girl.glb`, `course-bot.glb`, `course-monster.glb`: the bodies, each
  with the skeleton and its own colours (plain materials, no image textures).
- `classmate.glb`: a classmate who isn't one of the personas, on the course girl's body (teen
  proportions): deep brown skin, black hair in two afro puffs, a mustard top, jeans.
- `clips.glb`: the skeleton alone with the clips. Each clip keys only the bones it moves.
  - `idle`: Quaternius' `Idle_Neutral`, moved onto the skeleton.
  - Matko's own, keyframed by hand in Blender (Mixamo clips served only as a reference for the
    timing and poses; none of their keyframes are used): `point` (points ahead and up, 3 s),
    `disapprove` (wags an index finger and shakes the head, 4 s), `clap` (claps in front of the
    chest, 5 s; the app stands a seated student up for it), `sit-crossed` (rests cross-legged,
    breathing; a 4 s loop), `talk` (cross-legged, chats, 6 s) and `stand-talk` (stands and talks to
    the class: a hand on the hip, open-handed gestures; a 6 s loop, the presenter's).
- `clips-mixamo.glb`: clips from **Mixamo** (Adobe), moved onto the skeleton in Blender, for the
  presenter and the practice test: `stand-idle` (Breathing Idle, 10 s), `stand-pointing`
  (Pointing, 2.8 s), `hip-hop-dance-1` (Tut Hip Hop Dance, 17 s), `breakdance-freeze`
  (Breakdance Freeze Var 4, 5 s), `breakdance-footwork` (Breakdance Footwork 1, 3.2 s),
  `hip-hop-dance-2` and `hip-hop-dance-3` (Hip Hop Dancing, two versions, 5.2 and 6.4 s),
  `salsa-dance` (Salsa Dancing, 4.5 s), `jazz-dance-1` and `jazz-dance-2` (Jazz Dancing, two
  versions, 5.5 and 2.3 s; the second's forward travel removed so it stays in place) and
  `stand-talk-mixamo` (Talking, the second version, 5.2 s).
  **Not CC0**: under Adobe's terms, as read here, Mixamo animations may be used in a project but
  not redistributed on their own, so they're kept apart from the CC0 clips, and must not go into
  shared packs. Replace them with Matko's own before relying on them.
- `source/characters.blend`: the editable source (scene "Matko characters"; one collection per
  persona, `Rig man` with the clips).

## The skeleton

Mixamo's layout, so Mixamo-style clips play on it as they were made: the same bone names (without
the `mixamorig:` prefix), hierarchy and rest directions, T-pose, in metres, facing +Z once exported.
`Hips` is the root and carries everything (spine and legs); then `Spine` → `Spine1` → `Spine2` →
`Neck` → `Head` → `HeadTop_End`; `LeftShoulder` → `LeftArm` → `LeftForeArm` → `LeftHand` →
`LeftHandThumb1`–`4`, `LeftHandIndex1`–`4`, `Middle`, `Ring`, `Pinky`; `LeftUpLeg` → `LeftLeg` →
`LeftFoot` → `LeftToeBase` → `LeftToe_End`; the same on the right. The reference armature is
`Mixamo ref` in the Blender file.

A body for it keeps each bone's rest direction (the clips are rotations relative to it); its joints
sit where its body needs them (the monster's limbs are shorter; the course boy, girl and the
classmate have teen proportions). The app scales a clip's hip movement to each body's hip height.

`local/` (git-ignored) may hold Mixamo's own characters for comparison (`original-boy.gltf`,
`original-girl.gltf`); the classroom shows them when they're there. They can't be shared, so they
never go into the repository.

## Sources and licences

- Bodies of the boy, the girl and the bot, and the skeleton: Quaternius' **Hoodie Character**
  (https://poly.pizza/m/gKLBoRsyKe) and **Animated Woman** (https://poly.pizza/m/qJ2gsTUBHL), both
  published as **CC0** (public domain) on Poly Pizza, recoloured; the girl's ponytail and the bot's
  head and chest light are Matko's own.
- The monster: Matko's own, modelled in Blender.
- Everything here is CC0 1.0 except `clips-mixamo.glb` (above). Credit isn't required; Matko
  credits Quaternius anyway.
