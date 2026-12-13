# The space scene's bot

The bot who sits in the ship in the intro's space scene (`src/components/landing/space-scene.tsx`).
It came from the classroom prototype, which now lives outside the app with the other drafts.

- `course-bot.glb`: the bot's body on a skeleton with Mixamo's layout (the same bone names, without
  the `mixamorig:` prefix, hierarchy and rest directions; T-pose, in metres, facing +Z), with its own
  colours (plain materials, no image textures).
- `clips.glb`: the skeleton alone with Matko's own clips (the scene plays `wave`). Each clip keys
  only the bones it moves.

## Sources and licences

- The bot's body and the skeleton: Quaternius' **Hoodie Character**
  (https://poly.pizza/m/gKLBoRsyKe), published as **CC0** (public domain) on Poly Pizza,
  recoloured; the bot's head and chest light are Matko's own.
- `idle` in `clips.glb` is Quaternius' `Idle_Neutral` (CC0), moved onto the skeleton; the other
  clips were keyframed by hand in Blender.
- Everything here is CC0 1.0. Credit isn't required; Matko credits Quaternius anyway.
