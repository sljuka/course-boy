# Classroom characters

The classroom's students (the 3D prototype): Matko's four personas, each its own body on one
shared skeleton, the classroom's standard, so every clip plays on every body.

- `course-boy.glb`, `course-girl.glb`, `course-bot.glb`, `course-monster.glb`: the bodies, each
  with the skeleton and its own colours (plain materials, no image textures).
- `clips.glb`: the skeleton alone with the clips. Each clip keys only the bones it moves.
  - `idle`: Quaternius' `Idle_Neutral`, moved onto the skeleton.
  - Matko's own, keyframed by hand in Blender (Mixamo clips served only as a reference for the
    timing and poses; none of their keyframes are used): `point` (points ahead and up, 3 s),
    `disapprove` (wags an index finger and shakes the head, 4 s), `clap` (claps in front of the
    chest, 5 s; the app stands a seated student up for it), `sit-crossed` (rests cross-legged,
    breathing; a 4 s loop) and `talk` (cross-legged, chats, 6 s).
- `source/characters.blend`: the editable source (scene "Matko characters"; one collection per
  persona, `Rig man` with the clips).

## The skeleton

Quaternius' character rig, cleaned up: in metres, Y up and facing +Z once exported, T-pose; feet
on the legs (not an IK root), knee pole bones removed, a toe bone added (`LeftToes`, used to set
the feet flat), every bone pointing at its child. Bone names follow Mixamo's, without its prefix:

`Root` → `Body` → `Hips` → `Spine` → `Chest` → `UpperChest` → `Neck` → `Head`;
`LeftShoulder` → `LeftArm` → `LeftForeArm` → `LeftHand` → `LeftHandIndex1`–`4`, `Middle`, `Ring`,
`Pinky` (four each) and `LeftHandThumb1`–`3`; `Body` → `LeftUpLeg` → `LeftLeg` → `LeftFoot` →
`LeftToes`; the same on the right.

A body for it keeps each bone's rest orientation (the clips are rotations relative to it); its
joints may move (the monster's limbs are shorter and its shoulders at its sides).

## Sources and licences

- Bodies of the boy, the girl and the bot, and the skeleton: Quaternius' **Hoodie Character**
  (https://poly.pizza/m/gKLBoRsyKe) and **Animated Woman** (https://poly.pizza/m/qJ2gsTUBHL), both
  published as **CC0** (public domain) on Poly Pizza, recoloured; the girl's ponytail and the bot's
  head and chest light are Matko's own.
- The monster: Matko's own, modelled in Blender.
- Everything here is CC0 1.0. Credit isn't required; Matko credits Quaternius anyway.
