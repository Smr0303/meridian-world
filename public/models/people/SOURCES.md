# People: sources and licence

Every file in this folder was made from the **Microsoft Rocketbox Avatar Library**
(https://github.com/microsoft/Microsoft-Rocketbox), which Microsoft publishes under the MIT licence
reproduced at the end of this file. Nothing here comes from anywhere else.

## What is here

- `<Avatar>.bin`: one avatar's mesh, reduced from the library's FBX to 23 bones (fingers and face
  folded into the hand and head, fingers relaxed), in metres, y up, facing +z, feet on the origin.
  Format `MAV1`: 4-byte magic, uint32 length of a JSON header, the header (bones, material parts,
  offsets), then position float32x3, uv float32x2, index uint16, normal int8x3, skinIndex uint8x4,
  skinWeight uint8x4.
- `<Avatar>_<part>.jpg|png`: that avatar's colour textures, scaled down from the library's 2048 px
  TGA files with macOS `sips` (body 1024 px, head 768 px, everything else 512 px; `opacity` keeps
  its alpha channel as PNG). Normal and specular maps were not used.
- `clips.bin`: ten motion-capture clips baked onto the same 23 bones at 30 frames a second with the
  forward travel removed. Format `MCL1`: magic, JSON header length, header, then per clip the root
  position (float32x3 per frame, in leg lengths) followed by the bone rotations (int16x4 per bone
  per frame).

They are read by `src/entities/avatar.js`. The converters that made them are not part of the game.

## Files downloaded (205 files, 928,471,451 bytes in all)

| Source | Bytes | Became |
| --- | ---: | --- |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Sports_Female_01/Export/Sports_Female_01.fbx | 593,872 | `Sports_Female_01.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Sports_Female_01/Textures/f021_body_color.tga | 12,582,956 | `Sports_Female_01_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Sports_Female_01/Textures/f021_head_color.tga | 12,582,956 | `Sports_Female_01_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Female_04/Export/Business_Female_04.fbx | 588,672 | `Business_Female_04.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Female_04/Textures/f020_body_color.tga | 12,582,956 | `Business_Female_04_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Female_04/Textures/f020_head_color.tga | 12,582,956 | `Business_Female_04_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Female_04/Textures/f020_opacity_color.tga | 2,097,196 | `Business_Female_04_opacity.png` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Male_01/Export/Business_Male_01.fbx | 520,704 | `Business_Male_01.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Male_01/Textures/m005_body_color.tga | 12,582,956 | `Business_Male_01_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Male_01/Textures/m005_head_color.tga | 12,582,956 | `Business_Male_01_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Male_01/Textures/m005_opacity_color.tga | 4,194,348 | `Business_Male_01_opacity.png` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Male_05/Export/Business_Male_05.fbx | 501,296 | `Business_Male_05.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Male_05/Textures/m016_body_color.tga | 12,582,956 | `Business_Male_05_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Male_05/Textures/m016_head_color.tga | 12,582,956 | `Business_Male_05_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Male_06/Export/Business_Male_06.fbx | 507,712 | `Business_Male_06.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Male_06/Textures/m025_body_color.tga | 12,582,956 | `Business_Male_06_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Male_06/Textures/m025_head_color.tga | 12,582,956 | `Business_Male_06_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Delivery_Male_01/Export/Delivery_Male_01.fbx | 511,312 | `Delivery_Male_01.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Delivery_Male_01/Textures/m112_body_color.tga | 12,582,956 | `Delivery_Male_01_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Delivery_Male_01/Textures/m112_head_color.tga | 12,582,956 | `Delivery_Male_01_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_01/Export/Female_Adult_01.fbx | 609,152 | `Female_Adult_01.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_01/Textures/f001_body_color.tga | 12,582,956 | `Female_Adult_01_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_01/Textures/f001_head_color.tga | 12,582,956 | `Female_Adult_01_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_01/Textures/f001_opacity_color.tga | 16,777,260 | `Female_Adult_01_opacity.png` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_02/Export/Female_Adult_02.fbx | 580,800 | `Female_Adult_02.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_02/Textures/f002_body_color.tga | 12,582,956 | `Female_Adult_02_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_02/Textures/f002_head_color.tga | 12,582,956 | `Female_Adult_02_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_02/Textures/f002_opacity_color.tga | 4,194,348 | `Female_Adult_02_opacity.png` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_13/Export/Female_Adult_13.fbx | 605,168 | `Female_Adult_13.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_13/Textures/f019_body_color.tga | 12,582,956 | `Female_Adult_13_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_13/Textures/f019_head_color.tga | 12,582,956 | `Female_Adult_13_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_13/Textures/f019_opacity_color.tga | 16,777,260 | `Female_Adult_13_opacity.png` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_17/Export/Female_Adult_17.fbx | 593,440 | `Female_Adult_17.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_17/Textures/f006_body_color.tga | 12,582,956 | `Female_Adult_17_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_17/Textures/f006_head_color.tga | 12,582,956 | `Female_Adult_17_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_17/Textures/f006_opacity_color.tga | 4,194,348 | `Female_Adult_17_opacity.png` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Party_01/Export/Female_Party_01.fbx | 683,648 | `Female_Party_01.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Party_01/Textures/f010_body_color.tga | 12,582,956 | `Female_Party_01_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Party_01/Textures/f010_head_color.tga | 12,582,956 | `Female_Party_01_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Party_01/Textures/f010_opacity_color.tga | 16,777,260 | `Female_Party_01_opacity.png` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Party_02/Export/Female_Party_02.fbx | 657,232 | `Female_Party_02.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Party_02/Textures/f022_body_color.tga | 12,582,956 | `Female_Party_02_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Party_02/Textures/f022_head_color.tga | 12,582,956 | `Female_Party_02_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Party_02/Textures/f022_opacity_color.tga | 16,777,260 | `Female_Party_02_opacity.png` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_01/Export/Male_Adult_01.fbx | 521,472 | `Male_Adult_01.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_01/Textures/m002_body_color.tga | 12,582,956 | `Male_Adult_01_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_01/Textures/m002_head_color.tga | 12,582,956 | `Male_Adult_01_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_01/Textures/m002_opacity_color.tga | 16,777,260 | `Male_Adult_01_opacity.png` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_10/Export/Male_Adult_10.fbx | 541,104 | `Male_Adult_10.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_10/Textures/m024_body_color.tga | 12,582,956 | `Male_Adult_10_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_10/Textures/m024_head_color.tga | 12,582,956 | `Male_Adult_10_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_10/Textures/m024_opacity_color.tga | 4,194,348 | `Male_Adult_10_opacity.png` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_11/Export/Male_Adult_11.fbx | 487,744 | `Male_Adult_11.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_11/Textures/m001_body_color.tga | 12,582,956 | `Male_Adult_11_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_11/Textures/m001_head_color.tga | 12,582,956 | `Male_Adult_11_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_12/Export/Male_Adult_12.fbx | 487,776 | `Male_Adult_12.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_12/Textures/m007_body_color.tga | 12,582,956 | `Male_Adult_12_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_12/Textures/m007_head_color.tga | 12,582,956 | `Male_Adult_12_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_14/Export/Male_Adult_14.fbx | 486,032 | `Male_Adult_14.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_14/Textures/m012_body_color.tga | 12,582,956 | `Male_Adult_14_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_14/Textures/m012_head_color.tga | 12,582,956 | `Male_Adult_14_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_16/Export/Male_Adult_16.fbx | 531,664 | `Male_Adult_16.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_16/Textures/m019_body_color.tga | 12,582,956 | `Male_Adult_16_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_16/Textures/m019_head_color.tga | 12,582,956 | `Male_Adult_16_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_17/Export/Male_Adult_17.fbx | 495,328 | `Male_Adult_17.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_17/Textures/m022_body_color.tga | 12,582,956 | `Male_Adult_17_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_17/Textures/m022_head_color.tga | 12,582,956 | `Male_Adult_17_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_18/Export/Male_Adult_18.fbx | 475,888 | `Male_Adult_18.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_18/Textures/m023_body_color.tga | 12,582,956 | `Male_Adult_18_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_18/Textures/m023_head_color.tga | 12,582,956 | `Male_Adult_18_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_20/Export/Male_Adult_20.fbx | 519,408 | `Male_Adult_20.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_20/Textures/m027_body_color.tga | 12,582,956 | `Male_Adult_20_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_20/Textures/m027_head_color.tga | 12,582,956 | `Male_Adult_20_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Military_Male_01/Export/Military_Male_01.fbx | 908,640 | `Military_Male_01.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Military_Male_01/Textures/sm002_body_color_acu.tga | 12,582,956 | `Military_Male_01_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Military_Male_01/Textures/sm002_head_color.tga | 12,582,956 | `Military_Male_01_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Military_Male_01/Textures/sm002_helmet_color_acu.tga | 12,582,956 | `Military_Male_01_helmet.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Military_Male_01/Textures/sm002_equipment_color_acu.tga | 6,291,500 | `Military_Male_01_equipment.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Military_Male_05/Export/Military_Male_05.fbx | 524,624 | `Military_Male_05.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Military_Male_05/Textures/sm022_body_color_acu.tga | 12,582,956 | `Military_Male_05_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Military_Male_05/Textures/sm022_head_color_acu.tga | 12,582,956 | `Military_Male_05_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Police_Male_02/Export/Police_Male_02.fbx | 695,888 | `Police_Male_02.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Police_Male_02/Textures/m158_body_color.tga | 12,582,956 | `Police_Male_02_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Police_Male_02/Textures/m158_head_color.tga | 12,582,956 | `Police_Male_02_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Police_Male_02/Textures/m158_helmet_color.tga | 12,582,956 | `Police_Male_02_helmet.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Police_Male_02/Textures/m158_equipment_color.tga | 3,145,772 | `Police_Male_02_equipment.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Police_Male_02/Textures/m158_opacity_color.tga | 1,048,620 | `Police_Male_02_opacity.png` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Police_Male_03/Export/Police_Male_03.fbx | 725,744 | `Police_Male_03.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Police_Male_03/Textures/m172_body_color.tga | 12,582,956 | `Police_Male_03_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Police_Male_03/Textures/m172_head_color.tga | 12,582,956 | `Police_Male_03_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Police_Male_03/Textures/m172_equipment_color.tga | 12,582,956 | `Police_Male_03_equipment.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Police_Male_07/Export/Police_Male_07.fbx | 509,024 | `Police_Male_07.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Police_Male_07/Textures/m176_body_color.tga | 12,582,956 | `Police_Male_07_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Police_Male_07/Textures/m176_head_color.tga | 12,582,956 | `Police_Male_07_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Security_Female_01/Export/Security_Female_01.fbx | 626,544 | `Security_Female_01.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Security_Female_01/Textures/f170_body_color.tga | 12,582,956 | `Security_Female_01_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Security_Female_01/Textures/f170_head_color.tga | 12,582,956 | `Security_Female_01_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Security_Female_01/Textures/f170_hat_color.tga | 6,291,500 | `Security_Female_01_hat.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Security_Male_01/Export/Security_Male_01.fbx | 592,928 | `Security_Male_01.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Security_Male_01/Textures/m171_body_color.tga | 12,582,956 | `Security_Male_01_body.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Security_Male_01/Textures/m171_head_color.tga | 12,582,956 | `Security_Male_01_head.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Security_Male_01/Textures/m171_equipment_color.tga | 6,291,500 | `Security_Male_01_equipment.jpg` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations/all_animations_max_motextr_xy/m_walk_neutral.max.fbx | 958,512 | clip `m_walk` in `clips.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations/all_animations_max_motextr_xy/m_run_neutral.max.fbx | 877,760 | clip `m_run` in `clips.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations/all_animations_max_motextr_xy/f_walk_neutral.max.fbx | 1,002,832 | clip `f_walk` in `clips.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations/all_animations_max_motextr_xy/f_run_neutral.max.fbx | 895,504 | clip `f_run` in `clips.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations/all_animations_max_motextr_static/m_idle_neutral_01.max.fbx | 2,418,544 | clip `m_idle` in `clips.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations/all_animations_max_motextr_static/f_idle_neutral_01.max.fbx | 2,959,360 | clip `f_idle` in `clips.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations/all_animations_max_motextr_static/m_dancing_cool.max.fbx | 5,111,840 | clip `m_dance` in `clips.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations/all_animations_max_motextr_static/m_dancing_neutral.max.fbx | 3,925,376 | clip `m_dance2` in `clips.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations/all_animations_max_motextr_static/f_dancing_cool.max.fbx | 4,251,696 | clip `f_dance` in `clips.bin` |
| https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations/all_animations_max_motextr_static/f_dancing_neutral.max.fbx | 4,442,480 | clip `f_dance2` in `clips.bin` |

Also downloaded, to choose which avatars to use, and not shipped: 95 preview pictures
`https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/<group>/<Avatar>/<Avatar>.png` (43,079,265 bytes in all), and the repository's `LICENSE.md` file.

## Licence of the source material

```
MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
