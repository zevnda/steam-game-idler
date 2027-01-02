using System;
using System.Diagnostics;
using System.Threading;
using SteamUtility.Core.Logging;

namespace SteamUtility.Daemon
{
    // Gives memory back to the system after a big job. .NET only cleans up when something new needs
    // the room, and an account that's just idling never does: loading a library of 776 games left
    // 67 MB behind, of which 1 MB was still used, for as long as the process ran.
    internal sealed class MemoryCleaner
    {
        // Less than this isn't worth stopping everything for, even if only for some milliseconds.
        private const long WorthCleaning = 16 * 1024 * 1024;

        // Jobs come in groups (the library, then the progress of every game), so this waits until
        // they're done.
        private static readonly TimeSpan AfterJob = TimeSpan.FromSeconds(5);

        // For what piles up without a job, such as Steam's own messages.
        private static readonly TimeSpan Otherwise = TimeSpan.FromMinutes(10);

        private readonly Timer _timer;
        private int _running;
        private long _left;

        public MemoryCleaner()
        {
            _timer = new Timer(_ => Clean(), null, Otherwise, Otherwise);
        }

        public void JobStarted() => Interlocked.Increment(ref _running);

        public void JobDone()
        {
            Interlocked.Decrement(ref _running);
            _timer.Change(AfterJob, Otherwise);
        }

        private void Clean()
        {
            // Everything stops for it, and a job's own data would only be in the way. JobDone asks again.
            if (Volatile.Read(ref _running) > 0)
            {
                return;
            }

            var before = InUse();
            if (before - _left < WorthCleaning)
            {
                return;
            }

            var watch = Stopwatch.StartNew();
            // Aggressive is the only mode that also hands the room back instead of keeping it ready.
            GC.Collect(GC.MaxGeneration, GCCollectionMode.Aggressive, blocking: true, compacting: true);
            _left = InUse();
            Log.Info(
                "Memory",
                $"Cleaned up: {before / 1024 / 1024} MB to {_left / 1024 / 1024} MB in {watch.ElapsedMilliseconds} ms"
            );
        }

        // What the last cleanup kept ready counts as well: the objects can be gone and the room not.
        private static long InUse() =>
            Math.Max(GC.GetTotalMemory(false), GC.GetGCMemoryInfo().TotalCommittedBytes);
    }
}
