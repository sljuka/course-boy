# Poly Haven models

Realistic models in the classroom (the 3D prototype), from Poly Haven (https://polyhaven.com):

- `sofa_02/`: [Sofa 02](https://polyhaven.com/a/sofa_02) by Kirill Sannikov (the couch).
- `potted_plant_04/`: [Potted Plant 04](https://polyhaven.com/a/potted_plant_04) by James Ray Cock
  (the plant by the left bench).

Each is Poly Haven's 1k glTF download, unchanged: the `.gltf`, its `.bin`, and 1024 px colour,
normal and roughness/metal textures. `src/components/classroom/prop.tsx` points the loader at each
file's built address. (Not packed into one GLB: its textures would then load from `blob:`
addresses, which the window's Content-Security-Policy doesn't allow fetching.)

License: CC0 (https://polyhaven.com/license): "You can redistribute them, share them around,
include them when sharing your own work, or even in a product you sell." Credit isn't required;
Matko credits the authors anyway.
