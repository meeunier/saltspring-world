# Salt Spring World usage in PostHog

The production site uses a [Netlify footer](posthog-footer.html) on every page. For map actions, [tour.ts](../tour.ts) and [ride/index.ts](../ride/index.ts) pass short [typed messages](../usage.ts) to the footer. These messages contain public stop keys resolved by the map and fixed categories. The footer also observes controls, dialogs and loading states. When changing the UI, check the selectors and status text in the footer.

## Reading the data

Count map pageviews with `entry_mode` to include visitors who left before the map opened. Count `Map load` to see how many maps became interactive. For Walk and Ride, compare destination requests with `enter` and `move_start`. An automatic link opening alone does not count as engagement. Use `$session_id` for sessions. One person can use several browsers or clear storage.

Search counts reflect pauses and changes in result buckets. A copied link does not prove anyone opened it. Review outcomes reflect what the visitor saw in the dialog. Closing it before a response can leave the outcome unknown. Distance is approximate and skips jumps of 50 metres or more between frames. Exit summaries require leaving the mode in the map.

Only use samples marked `map_asset` for transfer speeds. They estimate throughput for a single concurrent asset transfer of at least 64 KiB lasting at least 10 ms. Cache and service worker categories refer to individual resources. A visit can include both cached and uncached data.

## Privacy and deployment

The production origin check and Global Privacy Control or Do Not Track settings prevent loading the SDK on previews or opted-out visits. A blocked script or early exit can leave gaps. The map buffers at most 64 messages before the footer starts. The footer uses the existing anonymous browser and session identifiers with person profiles, autocapture, session replay and exception capture disabled. It removes query strings, fragments, campaign identifiers and referrer paths. Public destination keys include named boat views from the map. Do not add search text, notes, receipts, coordinates, private vessel identifiers, private links or preview content to events.

Check [IP data capture settings](https://posthog.com/docs/privacy/data-storage) in the production project and record whether Discard client IP data is enabled. Each event uses the unspecified address for `$ip` and sets `$geoip_disable` to true. This disables IP-based city and country breakdowns on every page with the footer. These fields do not conceal the network connection from the receiver or confirm its retention settings. Verify the stored properties separately when project access is available.

A hidden WebGPU layer can indicate a normal view transition. Count `webgpu_layer_hidden` separately from a lost graphics device. Floating docks and water share a pin category because a tide-relative pin can represent either.

Run `node --experimental-strip-types --test analytics.test.mjs` and exercise the built map with the footer in an isolated browser test. Inspect the actual SDK payload with network requests intercepted. Verify opted-out visits make no analytics requests.

The template stays outside `public/`. On an authorized release, compare the existing Netlify snippet with the last published template. Preserve unrelated settings. Replace the single `PROJECT_TOKEN` placeholder with the existing project token outside Git and update the same footer before `</body>`. Verify the live HTML contains one copy, then check pageviews, load stages, renderer and interactions. Cached documents can retain earlier tracking.

## Event reference

| Event | Trigger | Properties |
| --- | --- | --- |
| `$pageview` | Automatic page view (enriched on map) | Standard stripped PostHog fields + on map: `entry_mode`, `entry_link_type`, `viewport_class`, `input_mode` |
| `$pageleave` | Automatic page leave | Standard stripped PostHog fields |
| `Map load` | `harbour-interactive` mark (once) | `interactive_ms` (100 ms steps), `download_sample` (`map_asset`, `service_worker`, `cache`, `revalidated`, `too_fast`, `unmeasured`), `download_mbps_band` (when `map_asset`), `opening_mode` (`aerial`, `detailed`), `entry_mode`, `entry_link_type`, `entry_destination` (canonical stop only), `constrained_network`, `reduced_motion`, `viewport_class`, `input_mode` |
| `Map load stage` | `harbour-picture` and `harbour-detail` marks | `stage` (`picture`, `detail`), `elapsed_ms`, `since_interactive_ms`, `opening_mode`, plus `download_sample` / `download_mbps_band` on aerial `detail` |
| `Map load issue` | Asset/scene/mode load failure or retry/reload | `stage` (`opening`, `detail`, `fulford`, `road`, `ride`, `vehicle`, `entry_link`), `action` (`failed`, `retry`, `reload`), `online` |
| `Map renderer` | Renderer settled or changed | `renderer` (`webgl`, `webgpu`), `renderer_reason` (`default`, `forced`, `no_webgpu_api`, `active`, `gpu_unavailable`, `webgpu_layer_hidden`, `gpu_lost_or_error`, `still_webgl_after_15s`), `webgpu_supported`, `gpu_requested` |
| `Map engagement` | First meaningful map interaction (once per load) | `action` (`camera`, `destination`, `directory`, `walk`, `ride`, `pin`, `control`, `preview`), `time_to_engage_ms`, `since_interactive_ms`, `entry_mode` |
| `Map destination` | Canonical destination selection (no intermediate harbour resets, no raw hash tracking) | `destination` (canonical public stop key), `destination_group` (`overview`, `place`, `waterfront`, `downtown`, `estate`, `fulford`, `road`, `fuel`, `harbour_view`), `source` (`pin`, `directory`, `search`, `site_dialog`, `fuel_dialog`, `shore_nav`, `fuel_nav`, `explore_button`, `surface_tap`, `cat_tap`, `control`, `reset`, `back`, `pan_region`, `entry_link`, `hash_change`, `exit_mode`, `dock`) |
| `Map directory` | Places / site / fuel dialog open, debounced search, selection, or close | `action` (`open`, `search`, `select`, `close`), `dialog` (`places`, `site`, `fuel`), `source`, `used_search`, `result_bucket` (`0`, `1`, `2_5`, `6_20`, `21_plus`), `easter_egg`, `selection_type` (`destination`, `place`, `walk`, `ride`), `destination` |
| `Map roam` | Walk & Ride lifecycle, vehicles, coarse distance milestones, region transitions, and abilities | `action` (`queued`, `enter`, `move_start`, `progress`, `area_change`, `vehicle`, `ability`, `exit`), `mode` (`walk`, `ride`), `vehicle` (`foot`, `skateboard`, `bicycle`, `bonneville`, `cruiser`), `area` (`ganges`, `road`, `fulford`, `harbour`), `source`, `input` (`keyboard`, `touch`), `distance_band` (`0m`, `under_25m`, `25m`, `100m`, `500m`, `1km`, `2km`, `5km`, `10km`), `duration_band` (`under_10s`, `10_30s`, `30_120s`, `2_5m`, `5m_plus`), `transition` (`road`, `jump`, `vessel`), `ability` (`view_toggle`, `wheelie`, `sound`, `rescue`), `camera_view` (`cockpit`, `chase`) |
| `Map pin` | Spot pin drop, miss, loading wait, or dismiss | `action` (`drop`, `dismiss`, `miss`, `loading`), `pin_surface` (`storefront`, `water_or_dock`, `vessel`, `land`), `source` (`user`, `entry_link`, `hash_change`) |
| `Map share` | Copy or native share of a spot or view | `share_target` (`spot`, `view`), `share_method` (`copy`, `native`), `share_outcome` (`shared`, `copied`, `cancelled`, `fallback`) |
| `Map review` | Correction or proposal review dialog open/submit | `action` (`open`, `submitted`, `failed`), `review_kind` (`correction`, `proposal`), `prefilled` |
| `Map preview` | Personal world (`#world?`) or storefront build (`#build?`) preview | `action` (`open`, `invalid`, `dismiss`), `preview_kind` (`personal_world`, `storefront_build`), `world_type` (`build`, `place`, `swans`, `mixed`), `item_count_bucket` (`1`, `2_plus`), `destination`, `source` |
| `Map control` | Trusted map control adjustments | `control` (`time_of_day`, `tide`, `orbit_mode`, `scroll_action`, `face_north`, `panel_open`, `camera_step`), closed `value` |
| `Map outbound` | Trusted outbound, download, or cross-page link clicks | `category` (`business_website`, `boat_catalog`, `github`, `open_data`, `contact`, `data_download`, `guide`, `project_page`, `external`), `surface` (`directory`, `place_card`, `help`, `credits`, `about`, `contributors`, `make`, `other`) |
