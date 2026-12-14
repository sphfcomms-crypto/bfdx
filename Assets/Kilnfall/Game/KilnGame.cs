using System.Collections.Generic;
using UnityEngine;

namespace Kilnfall
{
    /// <summary>Owns a single run from the first pointer press through the final cascade.</summary>
    public sealed class KilnGame : MonoBehaviour
    {
        enum ScreenMode { Home, Gallery, Playing, Result }

        readonly HashSet<Breakable> remaining = new HashSet<Breakable>();
        readonly List<Breakable> pulseTargets = new List<Breakable>();
        readonly Vector3 launcherSeat = new Vector3(0, .63f, -6);
        ScreenMode mode;
        KilnUI ui;
        ProgressDatabase progress;
        KilnEffects effects;
        Camera view;
        Transform workshop, round, aimPivot, barrel, muzzle;
        Material guideMaterial;
        LineRenderer arc, marker;
        int stageIndex, shotsLeft, chapter = -1, pointerId;
        float lastShot, lastBreak, lastContact, shake, resultAt;
        bool holding, finishing;
        Vector3 velocity, cameraRest;

        // A freshly imported project may open an untitled scene on the first editor launch.
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void EnterFromUntitledScene()
        {
            if (string.IsNullOrEmpty(UnityEngine.SceneManagement.SceneManager.GetActiveScene().path) &&
                Application.CanStreamedLevelBeLoaded("Workshop"))
                UnityEngine.SceneManagement.SceneManager.LoadScene("Workshop");
        }

        void Awake()
        {
            Application.targetFrameRate = 60;
            QualitySettings.pixelLightCount = 2;
            QualitySettings.shadowDistance = 40f;
            QualitySettings.shadows = ShadowQuality.All;
            QualitySettings.antiAliasing = 4;
            Physics.defaultSolverIterations = 10;
            view = new GameObject("Workshop camera", typeof(Camera), typeof(AudioListener)).GetComponent<Camera>();
            view.tag = "MainCamera";
            view.transform.SetParent(transform, false);
            view.clearFlags = CameraClearFlags.Skybox;
            view.backgroundColor = KilnUI.Paper;
            view.nearClipPlane = .08f;
            view.farClipPlane = 110f;
            view.allowHDR = true;
            view.allowMSAA = true;
            cameraRest = new Vector3(0, 3.65f, -12.4f);
            view.transform.position = cameraRest;
            view.transform.LookAt(new Vector3(0, 1.82f, .1f));
            guideMaterial = new Material(Resources.Load<Shader>("KilnGuide"));
            effects = gameObject.AddComponent<KilnEffects>();
            progress = new ProgressDatabase();
            ui = gameObject.AddComponent<KilnUI>();
            ui.Initialize(progress, StartStage, Home, Gallery);
            Home();
        }

        void OnDestroy()
        {
            if (guideMaterial) Destroy(guideMaterial);
        }

        static Transform Child(Transform parent, string label)
        {
            var child = new GameObject(label).transform;
            child.SetParent(parent, false);
            return child;
        }

        void EnsureWorkshop(int nextChapter)
        {
            if (workshop && nextChapter == chapter) return;
            Retire(workshop);
            chapter = nextChapter;
            workshop = Child(transform, "Workshop");
            WorkshopArt.BuildStage(workshop, chapter);
            var floor = Child(workshop, "Work surface").gameObject.AddComponent<BoxCollider>();
            floor.center = new Vector3(0, -.22f, -3.25f);
            floor.size = new Vector3(11.4f, .44f, 11.5f);
        }

        static void Retire(Transform old)
        {
            if (!old) return;
            old.gameObject.SetActive(false);
            Destroy(old.gameObject);
        }

        void EndRound()
        {
            holding = finishing = false;
            shake = 0;
            if (view) view.transform.position = cameraRest;
            Retire(round);
            round = null;
            remaining.Clear();
        }

        void Home()
        {
            EndRound();
            mode = ScreenMode.Home;
            SetWorkshopVisible(false);
            ui.ShowHome();
        }

        void Gallery()
        {
            EndRound();
            mode = ScreenMode.Gallery;
            SetWorkshopVisible(false);
            ui.ShowGallery();
        }

        void SetWorkshopVisible(bool visible)
        {
            view.cullingMask = visible ? ~0 : 0;
            view.clearFlags = visible ? CameraClearFlags.Skybox : CameraClearFlags.SolidColor;
        }

        void StartStage(int index)
        {
            if (!progress.IsUnlocked(index)) return;
            EndRound();
            mode = ScreenMode.Playing;
            stageIndex = index;
            var stage = Campaign.Stages[index];
            EnsureWorkshop(index / 5);
            SetWorkshopVisible(true);
            round = Child(transform, stage.title);
            aimPivot = Child(round, "Swivel");
            aimPivot.position = launcherSeat;
            barrel = Child(aimPivot, "Marble press");
            WorkshopArt.BuildLauncher(barrel);
            muzzle = Child(aimPivot, "Mouth");
            muzzle.localPosition = Vector3.forward * .96f;
            arc = Guide("Aim path", .018f, new Color(1f,.93f,.63f,.8f), 25, false);
            marker = Guide("Aim ring", .029f, new Color(1f,.92f,.62f,1), 32, true);
            for (int i = 0; i < stage.targets.Length; i++)
            {
                var placement = stage.targets[i];
                Transform piece = Child(round, placement.kind.ToString());
                piece.position = placement.position;
                WorkshopArt.BuildTarget(piece, placement.kind.ToString(), i + 11 * index);
                var target = piece.gameObject.AddComponent<Breakable>();
                target.Initialize(this, placement.kind);
                remaining.Add(target);
            }
            shotsLeft = stage.maxShots;
            lastShot = lastContact = lastBreak = -10f;
            ui.ShowHud(index, shotsLeft, remaining.Count);
            FrameCamera();
            Aim(view.WorldToScreenPoint(stage.targets[0].position));
        }

        LineRenderer Guide(string label, float width, Color tint, int count, bool loop)
        {
            var line = Child(round, label).gameObject.AddComponent<LineRenderer>();
            line.sharedMaterial = guideMaterial;
            line.startWidth = line.endWidth = width;
            line.startColor = line.endColor = tint;
            line.positionCount = count;
            line.useWorldSpace = true;
            line.loop = loop;
            line.numCornerVertices = 2;
            line.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            line.receiveShadows = false;
            return line;
        }

        void FrameCamera()
        {
            // Keep the entire shelf visible on narrow screens.
            float vertical = 2f * Mathf.Atan(.43f / Mathf.Max(view.aspect,.4f)) * Mathf.Rad2Deg;
            view.fieldOfView = Mathf.Clamp(Mathf.Max(37, vertical), 37, 101);
        }

        void Update()
        {
            FrameCamera();
            if (mode != ScreenMode.Playing) return;
            if (Input.GetKeyDown(KeyCode.Escape)) { Gallery(); return; }
            if (Input.GetKeyDown(KeyCode.R)) { StartStage(stageIndex); return; }
            float now = Time.time;
            float recoil = Mathf.Exp(-18f * (now - lastShot));
            barrel.localPosition = Vector3.back * (.13f * recoil);
            shake = Mathf.MoveTowards(shake, 0, Time.deltaTime * .6f);
            view.transform.position = cameraRest + view.transform.right * (Mathf.Sin(now * 98f) * shake)
                + view.transform.up * (Mathf.Cos(now * 76f) * shake * .55f);

            if (finishing)
            {
                if (now >= resultAt) Finish(remaining.Count == 0);
                return;
            }
            // The last marble can still strike, topple a tower and start another cascade.
            if (shotsLeft == 0 && now - lastShot > 2.7f &&
                (now - Mathf.Max(lastBreak, lastContact) > .9f || now - lastShot > 6f))
            {
                Finish(false);
                return;
            }
            if (shotsLeft > 0) ReadPointer();
        }

        void OnApplicationFocus(bool focus) { if (!focus) holding = false; }
        void OnApplicationPause(bool paused) { if (paused) holding = false; }

        void ReadPointer()
        {
            if (Input.touchCount > 0)
            {
                for (int i = 0; i < Input.touchCount; i++)
                {
                    var t = Input.GetTouch(i);
                    if (t.phase == TouchPhase.Began && !holding && !KilnUI.PointerOverUI(t.fingerId))
                    {
                        pointerId = t.fingerId;
                        holding = true;
                    }
                    if (!holding || pointerId != t.fingerId) continue;
                    Aim(t.position);
                    if (t.phase == TouchPhase.Ended)
                    {
                        holding = false;
                        if (!KilnUI.PointerOverUI(t.fingerId)) Fire();
                    }
                    if (t.phase == TouchPhase.Canceled) holding = false;
                }
                return;
            }
            // A browser or OS gesture can end the touch stream without an Ended frame.
            if (pointerId >= 0) holding = false;
            bool overUI = KilnUI.PointerOverUI();
            if (!overUI) Aim(Input.mousePosition);
            if (Input.GetMouseButtonDown(0))
            {
                pointerId = -1;
                holding = !overUI;
            }
            if (Input.GetMouseButtonUp(0) && pointerId == -1)
            {
                if (holding && !overUI) Fire();
                holding = false;
            }
        }

        void Aim(Vector2 screen)
        {
            Ray ray = view.ScreenPointToRay(screen);
            Vector3 focus;
            RaycastHit hit;
            if (Physics.Raycast(ray, out hit, 90f, 1 << Breakable.Layer))
                focus = hit.point;
            else
            {
                float travel;
                var plane = new Plane(Vector3.forward, Vector3.zero);
                if (!plane.Raycast(ray, out travel)) return;
                focus = ray.GetPoint(travel);
            }
            focus.x = Mathf.Clamp(focus.x, -5.5f, 5.5f);
            focus.y = Mathf.Clamp(focus.y, .22f, 5.6f);
            // A fixed travel time makes a release land at the reticle, even across staggered rows.
            const float flight = .48f;
            Vector3 gravityOffset = .5f * Physics.gravity * flight * flight;
            Vector3 direction = (focus - launcherSeat - gravityOffset).normalized;
            aimPivot.rotation = Quaternion.LookRotation(direction);
            Vector3 origin = muzzle.position;
            velocity = (focus - origin - gravityOffset) / flight;
            for (int i = 0; i < arc.positionCount; i++)
            {
                float t = flight * i / (arc.positionCount - 1);
                arc.SetPosition(i, origin + velocity * t + .5f * Physics.gravity * t * t);
            }
            Vector3 center = focus - ray.direction * .05f;
            for (int i = 0; i < marker.positionCount; i++)
            {
                float angle = 2 * Mathf.PI * i / marker.positionCount;
                marker.SetPosition(i, center + .135f * (view.transform.right * Mathf.Cos(angle) + view.transform.up * Mathf.Sin(angle)));
            }
        }

        void Fire()
        {
            if (finishing || shotsLeft <= 0 || Time.time - lastShot < .36f) return;
            lastShot = Time.time;
            shotsLeft--;
            shake = .035f;
            var ball = Child(round, "Glaze marble");
            ball.position = muzzle.position;
            var shell = Child(ball, "Glaze");
            shell.localScale = Vector3.one * .42f;
            WorkshopArt.BuildMarble(shell);
            ball.gameObject.AddComponent<SphereCollider>().radius = .21f;
            var rb = ball.gameObject.AddComponent<Rigidbody>();
            rb.mass = 3.5f;
            rb.interpolation = RigidbodyInterpolation.Interpolate;
            rb.collisionDetectionMode = CollisionDetectionMode.ContinuousDynamic;
            rb.velocity = velocity;
            var marble = ball.gameObject.AddComponent<GlazeMarble>();
            marble.Initialize(this);
            Destroy(ball.gameObject, 2.45f);
            effects.Play("Throw", .58f);
            ui.UpdateHud(shotsLeft, remaining.Count);
            arc.enabled = marker.enabled = shotsLeft > 0;
        }

        public void Impact(Breakable direct, Vector3 contact)
        {
            if (mode != ScreenMode.Playing || finishing) return;
            lastContact = Time.time;
            Vector3 center = direct ? direct.transform.position : contact;
            pulseTargets.Clear();
            pulseTargets.AddRange(remaining);
            foreach (var piece in pulseTargets)
            {
                if (!piece) continue;
                Vector3 offset = piece.transform.position - center;
                float distance = offset.magnitude;
                if (piece == direct || (distance <= 1.25f && piece.Kind != TargetKind.Stone))
                    Break(piece);
                else if (distance < 2.1f)
                    piece.Push(offset, 1f - distance / 2.1f);
            }
            shake = .065f;
        }

        public bool CanCollapse => mode == ScreenMode.Playing && !finishing &&
            shotsLeft < Campaign.Stages[stageIndex].maxShots;

        public void Break(Breakable piece)
        {
            if (mode != ScreenMode.Playing || !remaining.Remove(piece)) return;
            lastBreak = Time.time;
            Vector3 center = piece.transform.position;
            // A sleeping tower can outlive its support when a collider vanishes between steps.
            foreach (var other in remaining)
            {
                Vector3 offset = other.transform.position - center;
                if (offset.y > .15f && offset.y < 1.25f && Mathf.Abs(offset.x) < .99f && Mathf.Abs(offset.z) < .99f)
                    other.Wake();
            }
            effects.Burst(round, center, piece.Kind);
            piece.gameObject.SetActive(false);
            Destroy(piece.gameObject);
            ui.UpdateHud(shotsLeft, remaining.Count);
            if (remaining.Count == 0)
            {
                finishing = true;
                holding = false;
                resultAt = Time.time + .6f;
                arc.enabled = marker.enabled = false;
            }
        }

        void Finish(bool won)
        {
            mode = ScreenMode.Result;
            holding = false;
            int used = Campaign.Stages[stageIndex].maxShots - shotsLeft;
            arc.enabled = marker.enabled = false;
            view.transform.position = cameraRest;
            bool saved = true;
            if (won)
            {
                saved = progress.RecordClear(stageIndex, used);
                effects.Play("Chime", .65f);
            }
            ui.ShowResult(stageIndex, won, used);
            if (!saved) ui.ShowSaveWarning();
        }
    }
}
