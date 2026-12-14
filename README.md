# Kilnfall

Kilnfall is a single-player Unity physics puzzle. Aim a glazed marble at a stack of pottery, crates and carved stone. Clear the workbench before your marbles run out. The campaign includes 15 original puzzles across Clay Yard, Copper Works and Ash Terrace.

## Play in Unity

1. Add this project folder in Unity Hub and open it with Unity 2022.3.62f3.
2. Open `Assets/Kilnfall/Scenes/Workshop.unity` and press **Play**.
3. Select **Start playing**. Point and click to fire. On a touchscreen, hold to aim and release to fire.
4. Hit the base of a stack to bring down the pieces above it. A direct hit breaks any material. The impact also breaks nearby pottery and wood. Stone resists the impact around it and can break when toppled.
5. Use **Retry** or **R** to restart the level. **Gallery** or **Esc** returns to level selection. Progress saves on a clear.

Each clear unlocks the next stage. Matching or beating par earns three stars, par plus one earns two, and any other clear earns one. Replay stages from the gallery to improve your record.

## Android APK and WebGL builds

Use Unity 2022.3.62f3 with an active license on the build machine. Install Android Build Support with the Android SDK, NDK and OpenJDK, plus WebGL Build Support. Both players use the same Workshop scene, campaign, graphics and gallery.

| Deliverable | Unity menu | Generated output |
| --- | --- | --- |
| Android game | **Kilnfall → Build Android APK** | `Builds/Android/Kilnfall.apk` |
| Browser game | **Kilnfall → Build WebGL player** | `Builds/WebGL/index.html` and its accompanying runtime files |

The APK supports sideloading on compatible Android devices. The browser build uses Unity's WebGL player. Serve the entire `Builds/WebGL` folder over HTTP or HTTPS and keep its directories together. Configure the static host to serve WebAssembly files as `application/wasm`.

For automated builds, run these commands on the licensed GPU machine from the Unity project root. Set `UNITY_EDITOR` to the Unity executable on that machine.

```sh
"$UNITY_EDITOR" -batchmode -nographics -quit -projectPath "$PWD" \
  -buildTarget Android -executeMethod Kilnfall.Editor.BuildKilnfall.Android -logFile -
"$UNITY_EDITOR" -batchmode -nographics -quit -projectPath "$PWD" \
  -buildTarget WebGL -executeMethod Kilnfall.Editor.BuildKilnfall.WebGL -logFile -
```

## Project contents

| Area | Implementation |
| --- | --- |
| Campaign | `Assets/Kilnfall/Data/Resources/KilnfallCampaign.json` defines named stages, shot budgets, par and stack placements. Each stack is read from bottom to top. J is a jar, W is wood, and S is stone. |
| Gallery | All 15 stage cards use Blender gallery renders produced on Higgsfield GPU compute. Each image shows the starting layout and loads from `Assets/Kilnfall/Resources/KilnfallGallery/<stage-id>.png`. Cards without a PNG draw the campaign’s target placements. Stars and personal records come from the local save. |
| Progress database | Versioned JSON snapshots store best scores by stable stage ID. Desktop builds alternate between two files under `Application.persistentDataPath` so the last completed save survives an interrupted write. The browser storage branch uses PlayerPrefs. |
| Art and audio | Original procedural meshes, glaze and sky shaders, particle fragments and five synthesized sound effects. The bundled Barlow and Barlow Condensed fonts include their OFL licenses in `Assets/Kilnfall/UI/Resources/KilnfallFonts`. |
| Libraries | Unity's built-in renderer, 3D physics, legacy input, particle and audio modules, JsonUtility and uGUI. Dependencies are declared in `Packages/manifest.json`. |

## Preview and verification

`Previews/Keystone.png` is an offline render of the fifth stage using the authored meshes and gameplay camera. Lighting is approximate. The runtime C# compiled against Unity reference assemblies. Offline checks covered progression, save recovery, level layouts and interface sizing. The project archive contains the Unity source. Successful Android and WebGL exports produce separate player artifacts.
