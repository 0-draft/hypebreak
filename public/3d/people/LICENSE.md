# people.glb sources

The five people in `people.glb` (cleaner, lookout, cop, guard, office) are made from three characters in Quaternius' **Ultimate Animated Character Pack**, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (public domain):

| Character | Used for | Source |
| --- | --- | --- |
| Worker | cleaner | <https://poly.pizza/m/Yg2bQZO6Hj> |
| Casual Character | lookout, cop | <https://poly.pizza/m/kZ3DmIoGip> |
| Business Man | guard, office | <https://poly.pizza/m/JFrLIKqvCH> |

Pack page (licence: CC0): <https://quaternius.com/packs/ultimatedanimatedcharacter.html>.

`scripts/build-people.sh` downloads them, and `scripts/blender/people.py` with `people_cc0.py` changes them: the source rig and animations are dropped, the meshes are posed, decimated, recoloured and re-skinned onto this project's own 23-bone rig, and the clips (idle, walk, search, torch_idle, phone, look_back) are authored in `people.py`. The cop's cap is modelled in `people.py`.
