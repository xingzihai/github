"""Run with python3 -m unittest."""
import unittest

from intro import CUES, FPS, ROOT, animation_time, detect_hits, sync_cues


class TimingTests(unittest.TestCase):
    def test_default_poses(self):
        for seconds, pose in CUES:
            self.assertAlmostEqual(animation_time(seconds), pose)

    def test_local_audio_and_video(self):
        for file in ('assets/sting.flac', 'GitHub-Intro.mp4'):
            with self.subTest(file=file):
                cues = sync_cues(*detect_hits(ROOT / file))
                self.assertEqual(cues[-1][0], 3.4)
                self.assertEqual([pose for _, pose in cues], [pose for _, pose in CUES])
                self.assertTrue(all(a[0] < b[0] for a, b in zip(cues, cues[1:])))
                click = next(t for t, pose in cues if pose == 2.395)
                self.assertAlmostEqual(click, 1.5, delta=1/FPS)
                self.assertAlmostEqual(cues[-3][0], 1.985, delta=1/FPS)

    def test_quiet_tail_does_not_move_landing(self):
        cues = sync_cues(4., [(1.9, 200), (2.6, 180), (3.2, 15)])
        self.assertAlmostEqual(cues[-3][0], 2.6)
