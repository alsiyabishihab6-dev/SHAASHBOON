/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "3581db34a822570db8971b2e8a278dd7"
  }, {
    "url": "pwa-512x512.png",
    "revision": "3581db34a822570db8971b2e8a278dd7"
  }, {
    "url": "pwa-192x192.png",
    "revision": "7946f56d5a9e02a0a2a4c02ea591d347"
  }, {
    "url": "index.html",
    "revision": "86c44aeba04ab8545f60eb41b4eba0a8"
  }, {
    "url": "favicon.ico",
    "revision": "75474e0283c26d1b5c794ce9bcd83146"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "5f99a7769928f81a3e58c9f5741a23d4"
  }, {
    "url": "icons/icon-512x512.png",
    "revision": "c5b0044aa17829739d7ac475eee897d3"
  }, {
    "url": "icons/icon-192x192.png",
    "revision": "82e8d5e0df8bcbb6d62023e3c691b26d"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/index-Dg_8rNXD.css",
    "revision": null
  }, {
    "url": "assets/index-CeBWy9V0.js",
    "revision": null
  }, {
    "url": "assets/aistudio/vil__20261206_155055_119_0c228160.png",
    "revision": null
  }, {
    "url": "assets/aistudio/ttrtrttttrttrtrtrtrtrttetrtrtr_20261206_154642_436_adab5bad.png",
    "revision": null
  }, {
    "url": "assets/aistudio/smile_man_20261206_154540_267_0c8a557a.png",
    "revision": null
  }, {
    "url": "assets/aistudio/sarthak_20261206_154706_153_887ed496.png",
    "revision": null
  }, {
    "url": "assets/aistudio/red_eye_black_suit_20261206_154730_718_f4924ac2.png",
    "revision": null
  }, {
    "url": "assets/aistudio/nskbsvsusus_20261206_154505_536_ac0299f2.png",
    "revision": null
  }, {
    "url": "assets/aistudio/name_20261206_154605_963_8bf12d78.png",
    "revision": null
  }, {
    "url": "assets/aistudio/naira_20261206_154741_948_2600b8f7.png",
    "revision": null
  }, {
    "url": "assets/aistudio/hoo_20261206_154833_109_aee164ed.png",
    "revision": null
  }, {
    "url": "assets/aistudio/harish_20261206_155018_967_f7f68314.png",
    "revision": null
  }, {
    "url": "assets/aistudio/file_000000005e788211aed962dba4833f7f_ddbea088.png",
    "revision": null
  }, {
    "url": "assets/aistudio/eheh_20261206_155126_999_5d84f721.png",
    "revision": null
  }, {
    "url": "assets/aistudio/duo_cara_20261206_155006_784_0521d374.png",
    "revision": null
  }, {
    "url": "assets/aistudio/blob_20261206_154819_684_875e48d7.png",
    "revision": null
  }, {
    "url": "assets/aistudio/______________________________20261206_154549_220_1c5f5d8e.png",
    "revision": null
  }, {
    "url": "assets/aistudio/________________20261206_154558_309_1718e70a.png",
    "revision": null
  }, {
    "url": "assets/aistudio/___________20261206_155144_697_2e980cb5.png",
    "revision": null
  }, {
    "url": "assets/aistudio/__________20261206_154932_234_7eb81c55.png",
    "revision": null
  }, {
    "url": "assets/aistudio/__________20261206_154711_302_ba1556fd.png",
    "revision": null
  }, {
    "url": "assets/aistudio/_________20261206_154533_641_f2345e7a.png",
    "revision": null
  }, {
    "url": "assets/aistudio/_______20261206_154958_265_de04f3a5.png",
    "revision": null
  }, {
    "url": "assets/aistudio/_____20261206_154804_186_d1d489d0.png",
    "revision": null
  }, {
    "url": "assets/aistudio/____20261206_155023_803_d8dd04ec.png",
    "revision": null
  }, {
    "url": "assets/aistudio/____20261206_154648_573_bb79ae1f.png",
    "revision": null
  }, {
    "url": "assets/aistudio/___20261206_154617_028_bcf03def.png",
    "revision": null
  }, {
    "url": "assets/aistudio/__20261206_155240_085_52e1a53f.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Sr_sorridente_20261206_155036_185_eca98fbf.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Sad_20261206_155049_045_889ed7a5.png",
    "revision": null
  }, {
    "url": "assets/aistudio/RGB_20261206_154847_883_07bb6dc2.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Problems0_20261206_155206_968_9e167ff4.png",
    "revision": null
  }, {
    "url": "assets/aistudio/NULL_Soldier_of_Klem__naked__20261206_154631_801_3fb8ba9f.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Ljl_20261206_155224_365_4fbb4df7.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Herobrine_20261206_154721_769_f5d75a54.png",
    "revision": null
  }, {
    "url": "assets/aistudio/DARK_20261206_154528_113_b8f9aaf3.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Cutie_pie_20261206_154951_702_6fd970ec.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Black_20261206_154924_113_38187533.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Balresss_2027_20261206_154514_286_3d46fdf4.png",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "5f99a7769928f81a3e58c9f5741a23d4"
  }, {
    "url": "pwa-192x192.png",
    "revision": "7946f56d5a9e02a0a2a4c02ea591d347"
  }, {
    "url": "pwa-512x512.png",
    "revision": "3581db34a822570db8971b2e8a278dd7"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "3581db34a822570db8971b2e8a278dd7"
  }, {
    "url": "manifest.webmanifest",
    "revision": "f8f54017823e25799e4142913eaf46a0"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//, /^\/ws/]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
