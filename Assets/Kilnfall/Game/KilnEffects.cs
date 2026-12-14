using System.Collections.Generic;
using UnityEngine;

namespace Kilnfall
{
    public sealed class KilnEffects : MonoBehaviour
    {
        readonly Dictionary<string, AudioClip> sounds = new Dictionary<string, AudioClip>();
        AudioSource speaker;
        ParticleSystem debris;
        Material chipMaterial;
        Mesh chip;
        float lastClatter = -1;

        void Awake()
        {
            speaker = gameObject.AddComponent<AudioSource>();
            speaker.playOnAwake = false;
            speaker.spatialBlend = 0;
            foreach (string name in new[] { "Throw", "Jar", "Wood", "Stone", "Chime" })
                sounds[name] = Resources.Load<AudioClip>("Audio/" + name);
            chipMaterial = new Material(Resources.Load<Shader>("KilnGuide"));
            chip = new Mesh { name = "Glaze chips" };
            chip.vertices = new[] { new Vector3(-.51f,-.24f,0), new Vector3(.51f,-.16f,0),
                new Vector3(.05f,.68f,.02f), new Vector3(-.09f,.02f,.35f) };
            chip.triangles = new[] { 0,2,1, 0,1,3, 1,2,3, 2,0,3 };
            chip.colors32 = new[] { new Color32(213,213,213,255), new Color32(255,255,255,255),
                new Color32(233,233,233,255), new Color32(164,164,164,255) };
            chip.RecalculateNormals();
            chip.RecalculateBounds();
        }

        void OnDestroy()
        {
            if (chipMaterial) Destroy(chipMaterial);
            if (chip) Destroy(chip);
        }

        public void Play(string key, float volume)
        {
            var clip = sounds[key];
            if (clip) speaker.PlayOneShot(clip, volume);
        }

        ParticleSystem CreateDebris(Transform round)
        {
            var go = new GameObject("Flying fragments");
            go.transform.SetParent(round, false);
            var ps = go.AddComponent<ParticleSystem>();
            ps.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            var main = ps.main;
            main.loop = true;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.maxParticles = 420;
            main.gravityModifier = 1.3f;
            var emission = ps.emission;
            emission.enabled = false;
            var shape = ps.shape;
            shape.enabled = false;
            var spin = ps.rotationOverLifetime;
            spin.enabled = true;
            spin.z = new ParticleSystem.MinMaxCurve(-8f, 8f);
            var sizes = ps.sizeOverLifetime;
            sizes.enabled = true;
            sizes.size = new ParticleSystem.MinMaxCurve(1, new AnimationCurve(
                new Keyframe(0,1), new Keyframe(.64f,.9f), new Keyframe(1,0)));
            var renderer = ps.GetComponent<ParticleSystemRenderer>();
            renderer.renderMode = ParticleSystemRenderMode.Mesh;
            renderer.mesh = chip;
            renderer.sharedMaterial = chipMaterial;
            ps.Play();
            return ps;
        }

        public void Burst(Transform round, Vector3 position, TargetKind kind)
        {
            if (!debris || debris.transform.parent != round) debris = CreateDebris(round);
            var accent = kind == TargetKind.Jar ? new Color32(70,164,158,255) :
                kind == TargetKind.Wood ? new Color32(209,143,83,255) : new Color32(125,151,143,255);
            var warm = kind == TargetKind.Jar ? new Color32(255,192,126,255) : new Color32(224,197,153,255);
            for (int i = 0; i < 14; i++)
            {
                var vector = Random.insideUnitSphere;
                var emit = new ParticleSystem.EmitParams {
                    position = position + vector * .26f,
                    velocity = vector * Random.Range(1.6f,3.8f) + Vector3.up * 2f,
                    startColor = i % 4 == 0 ? warm : accent,
                    startSize = Random.Range(.075f,.23f),
                    startLifetime = Random.Range(.39f,.79f),
                    rotation = Random.Range(0,360)
                };
                debris.Emit(emit, 1);
            }
            if (Time.time - lastClatter > .048f)
            {
                Play(kind.ToString(), .52f);
                lastClatter = Time.time;
            }
        }
    }
}
