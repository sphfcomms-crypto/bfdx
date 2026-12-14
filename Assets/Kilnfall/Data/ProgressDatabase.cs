using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace Kilnfall
{
    public sealed class ProgressDatabase
    {
        [Serializable] private sealed class Score
        {
            public string stageId;
            public int shots;
        }

        [Serializable] private sealed class Snapshot
        {
            public int version;
            public long revision;
            public Score[] scores;
        }

        private const int SchemaVersion = 1;
        private const string StorageName = "kilnfall.progress.";
        private static readonly object Gate = new object();
        private readonly Dictionary<string, int> best = new Dictionary<string, int>();
        private bool dirty;

        public ProgressDatabase()
        {
            lock (Gate)
                Merge(ReadLatest());
        }

        public int TotalStars
        {
            get
            {
                int total = 0;
                for (int i = 0; i < Campaign.Stages.Length; i++)
                    total += Stars(i);
                return total;
            }
        }

        public bool IsUnlocked(int stageIndex)
        {
            if (stageIndex < 0 || stageIndex >= Campaign.Stages.Length)
                return false;
            return stageIndex == 0 || BestShots(stageIndex - 1) > 0 || BestShots(stageIndex) > 0;
        }

        public int BestShots(int stageIndex)
        {
            if (stageIndex < 0 || stageIndex >= Campaign.Stages.Length)
                return 0;
            int shots;
            best.TryGetValue(Campaign.Stages[stageIndex].id, out shots);
            return shots;
        }

        public int Stars(int stageIndex)
        {
            int shots = BestShots(stageIndex);
            if (shots == 0)
                return 0;
            int par = Campaign.Stages[stageIndex].par;
            if (shots <= par)
                return 3;
            return shots == par + 1 ? 2 : 1;
        }

        public bool RecordClear(int stageIndex, int shots)
        {
            lock (Gate)
            {
                Snapshot latest = ReadLatest();
                Merge(latest);
                if (!IsUnlocked(stageIndex) || shots < 1 || shots > Campaign.Stages[stageIndex].maxShots)
                    return false;

                int previous = BestShots(stageIndex);
                if (previous == 0 || shots < previous)
                {
                    best[Campaign.Stages[stageIndex].id] = shots;
                    dirty = true;
                }
                if (!dirty)
                    return true;

                var scores = new List<Score>(best.Count);
                foreach (var entry in best)
                    scores.Add(new Score { stageId = entry.Key, shots = entry.Value });
                scores.Sort((left, right) => string.CompareOrdinal(left.stageId, right.stageId));

                var snapshot = new Snapshot {
                    version = SchemaVersion,
                    revision = latest == null ? 1 : latest.revision + 1,
                    scores = scores.ToArray()
                };
                try
                {
                    // Keep the last committed generation intact while writing the next one.
                    Write((int)(snapshot.revision % 2), JsonUtility.ToJson(snapshot));
                    dirty = false;
                    return true;
                }
                catch (Exception e)
                {
                    Debug.LogWarning("Kilnfall could not save progress: " + e.Message);
                    return false;
                }
            }
        }

        private void Merge(Snapshot snapshot)
        {
            if (snapshot == null)
                return;
            foreach (Score row in snapshot.scores)
            {
                int previous;
                if (!best.TryGetValue(row.stageId, out previous) || row.shots < previous)
                    best[row.stageId] = row.shots;
            }
        }

        private static Snapshot ReadLatest()
        {
            Snapshot latest = null;
            for (int slot = 0; slot < 2; slot++)
            {
                try
                {
                    string json = Read(slot);
                    if (string.IsNullOrEmpty(json))
                        continue;
                    var candidate = JsonUtility.FromJson<Snapshot>(json);
                    if (candidate == null || candidate.version != SchemaVersion ||
                        candidate.revision < 1 || candidate.revision % 2 != slot || candidate.scores == null)
                        continue;
                    if (Array.Exists(candidate.scores, s => s == null || string.IsNullOrEmpty(s.stageId) || s.shots < 1))
                        continue;
                    if (latest == null || latest.revision < candidate.revision)
                        latest = candidate;
                }
                catch (Exception e)
                {
                    Debug.LogWarning("Kilnfall could not read progress slot " + slot + ": " + e.Message);
                }
            }
            return latest;
        }

        private static string Read(int slot)
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            return PlayerPrefs.GetString(StorageName + slot, "");
#else
            string path = Path.Combine(Application.persistentDataPath, StorageName + slot + ".json");
            return File.Exists(path) ? File.ReadAllText(path) : null;
#endif
        }

        private static void Write(int slot, string json)
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            PlayerPrefs.SetString(StorageName + slot, json);
            PlayerPrefs.Save();
#else
            Directory.CreateDirectory(Application.persistentDataPath);
            File.WriteAllText(Path.Combine(Application.persistentDataPath, StorageName + slot + ".json"), json);
#endif
        }
    }
}
