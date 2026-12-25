const { withProjectBuildGradle } = require('expo/config-plugins');

// The default CMake 3.22.1 ships Ninja 1.10, which fails on Windows paths over
// 260 characters (react-native-reanimated hits this). 3.31.6 ships Ninja 1.12,
// which supports long paths.
const CMAKE_VERSION = '3.31.6';
const MARKER = '// with-long-path-cmake';
// The root plugins evaluate the subprojects, so the version must be set before them.
const ANCHOR = 'apply plugin: "expo-root-project"';

const BLOCK = `${MARKER}
subprojects { project ->
  ['com.android.application', 'com.android.library'].each { id ->
    project.plugins.withId(id) {
      project.android.externalNativeBuild.cmake.version = '${CMAKE_VERSION}'
    }
  }
}

`;

module.exports = (config) =>
  withProjectBuildGradle(config, (config) => {
    const { contents } = config.modResults;
    if (contents.includes(MARKER)) return config;
    if (!contents.includes(ANCHOR)) {
      throw new Error(`with-long-path-cmake: could not find ${ANCHOR} in android/build.gradle`);
    }
    config.modResults.contents = contents.replace(ANCHOR, BLOCK + ANCHOR);
    return config;
  });
