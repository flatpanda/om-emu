// Runs any node command of the lab with another drawing of the park (testscene.mjs swapPark), to see that a test does
// not depend on what the start scene looks like; the preload reaches the children and the workers too:
//   NODE_OPTIONS="--import $PWD/emu/test/otherpark.mjs" node emu/bin/test.mjs --only "playback's keys"
// A page in a browser loads src/lab/scene.mjs itself and keeps the park.
import { swapPark } from './testscene.mjs';
swapPark();
