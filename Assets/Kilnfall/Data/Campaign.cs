using System;
using System.Collections.Generic;
using UnityEngine;

namespace Kilnfall
{
    public enum TargetKind { Jar, Wood, Stone }

    public struct TargetPlacement
    {
        public TargetKind kind;
        public Vector3 position;

        public TargetPlacement(TargetKind kind, Vector3 position)
        {
            this.kind = kind;
            this.position = position;
        }
    }

    public sealed class StageDefinition
    {
        public string id;
        public string title;
        public string region;
        public int maxShots;
        public int par;
        public TargetPlacement[] targets;
    }

    public static class Campaign
    {
        [Serializable] private class Catalog { public Stage[] stages; }
        [Serializable] private class Stage
        {
            public string id, title, region;
            public int maxShots, par;
            public Stack[] stacks;
        }
        [Serializable] private class Stack
        {
            public float x, z;
            public string pieces;
        }

        private static StageDefinition[] stages;

        public static StageDefinition[] Stages
        {
            get
            {
                if (stages == null)
                    stages = Load();
                return stages;
            }
        }

        private static StageDefinition[] Load()
        {
            TextAsset asset = Resources.Load<TextAsset>("KilnfallCampaign");
            if (asset == null)
                throw new InvalidOperationException("Missing KilnfallCampaign resource.");

            Catalog catalog = JsonUtility.FromJson<Catalog>(asset.text);
            if (catalog == null || catalog.stages == null || catalog.stages.Length == 0)
                throw new FormatException("The Kilnfall campaign contains no stages.");

            var result = new StageDefinition[catalog.stages.Length];
            var ids = new HashSet<string>();
            for (int index = 0; index < result.Length; index++)
            {
                Stage source = catalog.stages[index];
                if (source == null || string.IsNullOrEmpty(source.id) || !ids.Add(source.id) ||
                    string.IsNullOrEmpty(source.title) || string.IsNullOrEmpty(source.region) ||
                    source.par < 1 || source.maxShots < source.par ||
                    source.stacks == null || source.stacks.Length == 0)
                    throw new FormatException("Invalid Kilnfall stage at index " + index);

                var targets = new List<TargetPlacement>();
                foreach (Stack stack in source.stacks)
                {
                    if (stack == null || string.IsNullOrEmpty(stack.pieces))
                        throw new FormatException("Empty stack in stage " + source.id);
                    // Each string describes one stable column, starting at ground level.
                    for (int row = 0; row < stack.pieces.Length; row++)
                    {
                        TargetKind kind;
                        switch (stack.pieces[row])
                        {
                            case 'J': kind = TargetKind.Jar; break;
                            case 'W': kind = TargetKind.Wood; break;
                            case 'S': kind = TargetKind.Stone; break;
                            default: throw new FormatException("Unknown target in stage " + source.id);
                        }
                        targets.Add(new TargetPlacement(kind, new Vector3(stack.x, row + 0.5f, stack.z)));
                    }
                }
                result[index] = new StageDefinition {
                    id = source.id, title = source.title, region = source.region,
                    maxShots = source.maxShots, par = source.par, targets = targets.ToArray()
                };
            }
            return result;
        }
    }
}
