<template>
  <aside class="studio-sidebar" :aria-label="$t('ui.header.initial.subtitle')">
    <div class="studio-brand" data-tip="AI_Planner">
      <span class="studio-logo" aria-hidden="true"><AppIcon name="box" :size="18" /></span>
      <b id="brandTitle" class="sr-only">AI_Planner</b>
      <span id="subtitle" class="sr-only">{{ $t("ui.header.initial.subtitle") }}</span>
    </div>

    <div class="studio-sidebar-sep" aria-hidden="true"></div>

    <div class="studio-popover-wrap">
      <button type="button" class="btn studio-icon-btn" :class="{ on: openMenu === 'layout' }" :data-tip="$t('ui.room.layout')" :title="$t('ui.room.layout')" :aria-label="$t('ui.room.layout')" :aria-expanded="openMenu === 'layout'" @click.stop="toggleMenu('layout')">
        <AppIcon name="home" :size="16" />
      </button>
      <div v-show="openMenu === 'layout'" class="studio-popover studio-popover-side" @click.stop>
        <div class="studio-popover-title">{{ $t("ui.room.layout") }}</div>
        <RoomLayoutPicker />
      </div>
    </div>

    <button type="button" class="btn studio-icon-btn" id="houseSettings" :data-tip="$t('ui.house.dimensions')" :title="$t('ui.house.dimensions.blank.layout')" :aria-label="$t('ui.house.dimensions.blank.layout')">
      <AppIcon name="sliders" :size="16" />
    </button>

    <div class="studio-sidebar-sep" aria-hidden="true"></div>

    <button type="button" class="btn studio-icon-btn" id="undo" :data-tip="$t('ui.undo')" :title="$t('ui.undo')" :aria-label="$t('ui.undo')">
      <AppIcon name="undo" :size="16" />
    </button>
    <button type="button" class="btn studio-icon-btn" id="redo" :data-tip="$t('ui.redo')" :title="$t('ui.redo')" :aria-label="$t('ui.redo')">
      <AppIcon name="redo" :size="16" />
    </button>

    <div class="studio-sidebar-sep" aria-hidden="true"></div>

    <div class="studio-view-switch" id="viewSeg" title="Switch 2D / 3D (T)" data-en-title="Switch 2D / 3D (T)">
      <button type="button" class="btn studio-icon-btn" data-view="2d" :data-tip="$t('ui.two.d.plan')" :title="$t('ui.two.d.plan')" :aria-label="$t('ui.two.d.plan')">
        <AppIcon name="map" :size="16" />
      </button>
      <button type="button" class="btn studio-icon-btn" data-view="3d" :data-tip="$t('ui.three.d.scene')" :title="$t('ui.three.d.scene')" :aria-label="$t('ui.three.d.scene')">
        <AppIcon name="box" :size="16" />
      </button>
    </div>

    <div class="studio-sidebar-sep" aria-hidden="true"></div>

    <div class="studio-popover-wrap only2d">
      <button type="button" class="btn studio-icon-btn" :class="{ on: openMenu === 'layers' }" :data-tip="$t('ui.drawing.layers')" :title="$t('ui.drawing.layers')" :aria-label="$t('ui.drawing.layers')" @click.stop="toggleMenu('layers')" :aria-expanded="openMenu === 'layers'">
        <AppIcon name="layers" :size="16" />
      </button>
      <div v-show="openMenu === 'layers'" class="studio-popover studio-popover-layers studio-popover-side" @click.stop>
        <div class="studio-popover-title">{{ $t("ui.drawing.layers") }}</div>
        <div class="studio-popover-grid" id="layers">
          <button type="button" class="btn chip on" data-layer="dims"><AppIcon name="dimensions" :size="15" /><span>{{ $t("ui.dimensions") }}</span></button>
          <button type="button" class="btn chip on" data-layer="customDimensions"><AppIcon name="ruler" :size="15" /><span>{{ $t("ui.measurement.lines") }}</span></button>
          <button type="button" class="btn chip on" data-layer="labels"><AppIcon name="tag" :size="15" /><span>{{ $t("ui.rooms.2") }}</span></button>
          <button type="button" class="btn chip on" data-layer="furn"><AppIcon name="armchair" :size="15" /><span>{{ $t("ui.furniture") }}</span></button>
          <button type="button" class="btn chip" data-layer="grid"><AppIcon name="grid" :size="15" /><span>{{ $t("ui.grid") }}</span></button>
          <button type="button" class="btn chip" data-layer="bearing"><AppIcon name="wall" :size="15" /><span>{{ $t("ui.load.bearing.walls") }}</span></button>
          <button type="button" class="btn chip" id="constructionMode"><AppIcon name="compass" :size="15" /><span>{{ $t("ui.construction.drawing") }}</span></button>
          <button type="button" class="btn chip on" data-layer="smartSnap"><AppIcon name="magnet" :size="15" /><span>{{ $t("ui.smart.snapping") }}</span></button>
          <button type="button" class="btn chip" data-layer="diagnostics"><AppIcon name="activity" :size="15" /><span>{{ $t("ui.space.check") }}</span></button>
          <button type="button" class="btn chip on" data-layer="collisionWarnings"><AppIcon name="alert-triangle" :size="15" /><span>{{ $t("ui.collision.alerts") }}</span></button>
          <button type="button" class="btn chip on" data-layer="wallSnap"><AppIcon name="wall" :size="15" /><span>{{ $t("ui.snap.to.walls") }}</span></button>
        </div>
      </div>
    </div>

    <div class="studio-popover-wrap">
      <button type="button" class="btn studio-icon-btn" :class="{ on: openMenu === 'file' }" :data-tip="$t('ui.file')" :title="$t('ui.file')" :aria-label="$t('ui.file')" @click.stop="toggleMenu('file')" :aria-expanded="openMenu === 'file'">
        <AppIcon name="folder" :size="16" />
      </button>
      <div v-show="openMenu === 'file'" class="studio-popover studio-popover-file studio-popover-side" @click.stop>
        <ProjectLibrary />
        <div class="studio-popover-sep"></div>
        <div class="studio-popover-title">{{ $t("ui.file.import.export") }}</div>
        <div class="studio-popover-list">
          <button type="button" class="btn" id="exportPng" @click="closeMenus"><AppIcon name="image" :size="15" /><span>{{ $t("ui.export.image") }}</span></button>
          <button type="button" class="btn" id="exportConstruction" @click="closeMenus"><AppIcon name="blueprint" :size="15" /><span>{{ $t("ui.file.export.construction") }}</span></button>
          <button type="button" class="btn" id="exportJson" @click="closeMenus"><AppIcon name="save" :size="15" /><span>{{ $t("ui.export.project.json") }}</span></button>
          <button type="button" class="btn" id="importJson" @click="closeMenus"><AppIcon name="folder-open" :size="15" /><span>{{ $t("ui.file.import.plan") }}</span></button>
          <div class="studio-popover-sep"></div>
          <button type="button" class="btn" :disabled="cloudBusy" @click="saveCloud('googledrive')"><AppIcon name="cloud" :size="15" /><span>{{ $t("ui.cloud.save.drive") }}</span></button>
          <button type="button" class="btn" :disabled="cloudBusy" @click="saveCloud('dropbox')"><AppIcon name="cloud" :size="15" /><span>{{ $t("ui.cloud.save.dropbox") }}</span></button>
          <button type="button" class="btn" :disabled="cloudBusy" @click="saveCloud('one_drive')"><AppIcon name="cloud" :size="15" /><span>{{ $t("ui.cloud.save.onedrive") }}</span></button>
          <p v-if="cloudMessage" class="studio-cloud-status" role="status">{{ cloudMessage }}</p>
          <div class="studio-popover-sep"></div>
          <button type="button" class="btn danger" id="clearAll" @click="closeMenus"><AppIcon name="trash" :size="15" /><span>{{ $t("ui.clear.layout") }}</span></button>
          <button type="button" class="btn danger" id="reset" @click="closeMenus"><AppIcon name="refresh-cw" :size="15" /><span>{{ $t("ui.file.reset.default") }}</span></button>
        </div>
      </div>
    </div>

    <AccountPanel />

    <div class="studio-popover-wrap" id="langSel" role="group" aria-label="Language">
      <button type="button" class="btn studio-icon-btn" :class="{ on: openMenu === 'lang' }" :data-tip="$t('ui.language')" :title="$t('ui.language')" :aria-label="$t('ui.language')" :aria-expanded="openMenu === 'lang'" @click.stop="toggleMenu('lang')">
        <AppIcon name="globe" :size="16" />
      </button>
      <div v-show="openMenu === 'lang'" class="studio-popover studio-popover-side studio-popover-lang" @click.stop>
        <div class="studio-popover-title">{{ $t("ui.language") }}</div>
        <select class="locale-select" :value="localeState.locale" @change="setLocale($event.target.value); closeMenus()" aria-label="Language">
          <option v-for="item in locales" :key="item.code" :value="item.code">{{ item.name }}</option>
        </select>
      </div>
    </div>

    <div class="studio-sidebar-spacer"></div>

    <button type="button" class="btn studio-icon-btn" id="fullscreen" :data-tip="$t('ui.view.fullscreen')" :title="$t('ui.view.fullscreen.tooltip')" :aria-label="$t('ui.view.fullscreen')">
      <AppIcon name="maximize" :size="16" />
    </button>
    <button type="button" class="btn studio-icon-btn ribbon-help-button" :data-tip="$t('ui.user.guide')" :title="$t('ui.user.guide')" :aria-label="$t('ui.user.guide')" @click="openHelp">
      <AppIcon name="book-open" :size="16" />
    </button>
    <button type="button" class="btn studio-icon-btn" :data-tip="$t('ui.tutorial.settings.2')" :title="$t('ui.tutorial.settings.2')" :aria-label="$t('ui.tutorial.settings.2')" @click="openGuideSettings">
      <AppIcon name="settings" :size="16" />
    </button>

    <HouseSettings />
    <input type="file" id="fileIn" accept=".json,application/json" hidden>
  </aside>

  <nav class="studio-tool-rail only2d" aria-label="Editing Tools">
    <button type="button" class="btn studio-rail-lg on" data-tool="select" :data-tip="$t('ui.select')" :title="$t('ui.select') + ' (V)'" :aria-label="$t('ui.select')">
      <AppIcon name="mouse-pointer" :size="22" />
    </button>
    <button type="button" class="btn studio-rail-lg danger" id="deleteSel" disabled :data-tip="$t('ui.keyboard.delete.description')" :title="$t('ui.keyboard.delete.description')" :aria-label="$t('ui.keyboard.delete.description')">
      <AppIcon name="trash" :size="22" />
    </button>
    <button type="button" class="btn studio-rail-lg" id="dupSel" disabled :data-tip="$t('ui.keyboard.copy.description')" :title="$t('ui.keyboard.copy.description') + ' (Ctrl+D)'" :aria-label="$t('ui.keyboard.copy.description')">
      <AppIcon name="copy" :size="20" />
    </button>
    <button type="button" class="btn studio-rail-lg" id="catalogToggle" :data-tip="$t('ui.catalog.open')" :title="$t('ui.catalog.open')" :aria-label="$t('ui.catalog.open')" @click.stop="toggleCatalog">
      <AppIcon name="armchair" :size="20" />
    </button>

    <div class="studio-rail-sep"></div>

    <div class="studio-rail-group" id="tools">
      <button type="button" class="btn" data-tool="measure" :data-tip="$t('ui.measure')" :title="$t('ui.measure') + ' (M)'" :aria-label="$t('ui.measure')"><AppIcon name="ruler" :size="17" /></button>
      <button type="button" class="btn" data-tool="wallDraw" :data-tip="$t('ui.draw.wall')" :title="$t('ui.draw.wall')" :aria-label="$t('ui.draw.wall')"><AppIcon name="wall" :size="17" /></button>
      <button type="button" class="btn" data-tool="wallMove" :data-tip="$t('ui.move.wall')" :title="$t('ui.move.wall')" :aria-label="$t('ui.move.wall')"><AppIcon name="move" :size="17" /></button>
      <button type="button" class="btn" id="splitWall" :data-tip="$t('ui.split.wall')" :title="$t('ui.split.wall')" :aria-label="$t('ui.split.wall')"><AppIcon name="scissors" :size="17" /></button>
      <button type="button" class="btn" data-tool="demolish" :data-tip="$t('ui.modify.walls')" :title="$t('ui.modify.walls') + ' (X)'" :aria-label="$t('ui.modify.walls')"><AppIcon name="hammer" :size="17" /></button>
    </div>

    <div class="studio-rail-sep"></div>

    <div class="studio-popover-wrap studio-rail-pop">
      <button type="button" class="btn" :class="{ on: openMenu === 'arrange' }" :data-tip="$t('ui.rotate.group')" :title="$t('ui.rotate.group')" :aria-label="$t('ui.rotate.group')" @click.stop="toggleMenu('arrange')">
        <AppIcon name="group" :size="17" />
      </button>
      <div v-show="openMenu === 'arrange'" class="studio-popover studio-popover-arrange" @click.stop>
        <div class="studio-popover-title">{{ $t("ui.rotate.group") }}</div>
        <div class="studio-popover-grid" id="furnitureTransform">
          <button type="button" class="btn" data-furn-rotate="-15"><AppIcon name="rotate-ccw" :size="15" /><span>-15°</span></button>
          <button type="button" class="btn" data-furn-rotate="15"><AppIcon name="rotate-cw" :size="15" /><span>+15°</span></button>
          <button type="button" class="btn" data-furn-rotate="45"><AppIcon name="refresh-cw" :size="15" /><span>+45°</span></button>
          <button type="button" class="btn" data-furn-rotate="custom"><AppIcon name="crosshair" :size="15" /><span>{{ $t("ui.custom.angle") }}</span></button>
          <button type="button" class="btn" data-furn-group="create"><AppIcon name="group" :size="15" /><span>{{ $t("ui.create.group") }}</span></button>
          <button type="button" class="btn" data-furn-group="break"><AppIcon name="ungroup" :size="15" /><span>{{ $t("ui.ungroup") }}</span></button>
        </div>
        <div class="studio-popover-title" style="margin-top: 10px">{{ $t("ui.arrange.shift.multi.select") }}</div>
        <div class="studio-popover-grid" id="furnitureArrange">
          <button type="button" class="btn" data-furn-arrange="left"><AppIcon name="align-left" :size="15" /><span>{{ $t("ui.align.left") }}</span></button>
          <button type="button" class="btn" data-furn-arrange="centerX"><AppIcon name="align-center-h" :size="15" /><span>{{ $t("ui.center.horizontally") }}</span></button>
          <button type="button" class="btn" data-furn-arrange="right"><AppIcon name="align-right" :size="15" /><span>{{ $t("ui.align.right") }}</span></button>
          <button type="button" class="btn" data-furn-arrange="top"><AppIcon name="align-top" :size="15" /><span>{{ $t("ui.align.top") }}</span></button>
          <button type="button" class="btn" data-furn-arrange="centerY"><AppIcon name="align-center-v" :size="15" /><span>{{ $t("ui.center.vertically") }}</span></button>
          <button type="button" class="btn" data-furn-arrange="bottom"><AppIcon name="align-bottom" :size="15" /><span>{{ $t("ui.align.bottom") }}</span></button>
          <button type="button" class="btn" data-furn-arrange="distributeX"><AppIcon name="distribute-h" :size="15" /><span>{{ $t("ui.distribute.horizontally") }}</span></button>
          <button type="button" class="btn" data-furn-arrange="distributeY"><AppIcon name="distribute-v" :size="15" /><span>{{ $t("ui.distribute.vertically") }}</span></button>
        </div>
      </div>
    </div>
  </nav>

  <div class="studio-zoom-pill only2d" aria-label="Zoom & Scale">
    <button type="button" class="btn" id="zoomOut" title="Zoom out" data-en-title="Zoom out"><AppIcon name="zoom-out" :size="15" /></button>
    <button type="button" class="btn" id="zoomIn" title="Zoom in" data-en-title="Zoom in"><AppIcon name="zoom-in" :size="15" /></button>
    <button type="button" class="btn" id="fit" :title="$t('ui.fit') + ' (F)'"><AppIcon name="fit" :size="15" /></button>
    <div class="studio-rail-sep-v"></div>
    <button type="button" class="btn studio-scale-btn" id="s60" title="1:60">1:60</button>
    <button type="button" class="btn studio-scale-btn" id="s100" title="1:100">1:100</button>
  </div>

  <div class="studio-3d-pill only3d" aria-label="3D Controls">
    <div class="studio-btn-group" id="modes3d">
      <button type="button" class="btn on" data-mode="orbit"><AppIcon name="orbit" :size="15" /><span>{{ $t("ui.orbit") }}</span></button>
      <button type="button" class="btn" data-mode="walk"><AppIcon name="walk" :size="15" /><span>{{ $t("ui.walk") }}</span></button>
    </div>
    <div class="studio-rail-sep-v"></div>
    <div class="studio-btn-group">
      <button type="button" class="btn" id="vIso"><AppIcon name="box" :size="15" /><span>{{ $t("ui.isometric") }}</span></button>
      <button type="button" class="btn" id="vTop"><AppIcon name="arrow-down" :size="15" /><span>{{ $t("ui.top") }}</span></button>
    </div>
    <div class="studio-rail-sep-v"></div>
    <div class="studio-btn-group">
      <button type="button" class="btn chip on" data-cut="2.8"><AppIcon name="building" :size="15" /><span>{{ $t("ui.full.height.walls") }}</span></button>
      <button type="button" class="btn chip" data-cut="1.2"><AppIcon name="layers" :size="15" /><span>{{ $t("ui.cutaway.walls") }}</span></button>
    </div>
    <div class="studio-rail-sep-v"></div>
    <div class="studio-btn-group" id="toggles3d">
      <button type="button" class="btn chip on" data-t="furn"><AppIcon name="armchair" :size="15" /></button>
      <button type="button" class="btn chip on" data-t="labels"><AppIcon name="tag" :size="15" /></button>
      <button type="button" class="btn chip" data-t="night"><AppIcon name="moon" :size="15" /></button>
    </div>
    <label class="range"><span>{{ $t("ui.view.sunlight") }}</span> <input type="range" id="sun" min="7" max="18" step=".25" value="10" style="width:76px"><span id="sunT">10:00</span></label>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import { locales, localeState, setLocale, t } from '../i18n/index.js';
import RoomLayoutPicker from './RoomLayoutPicker.vue';
import HouseSettings from './HouseSettings.vue';
import AppIcon from './AppIcon.vue';
import AccountPanel from './AccountPanel.vue';
import ProjectLibrary from './ProjectLibrary.vue';
import { friendlyCloudError, saveProjectToCloud } from '../services/composioCloud.js';

const openMenu = ref(null);
const cloudBusy = ref(false);
const cloudMessage = ref('');
function toggleMenu(name) {
  openMenu.value = openMenu.value === name ? null : name;
}
function closeMenus() {
  openMenu.value = null;
}
async function saveCloud(provider) {
  cloudBusy.value = true;
  cloudMessage.value = '';
  try {
    const result = await saveProjectToCloud(provider);
    if (result?.ok) cloudMessage.value = result.folder ? `${t('ui.cloud.saved')} ${result.folder}` : t('ui.cloud.saved');
  } catch (error) {
    cloudMessage.value = friendlyCloudError(error);
  } finally {
    cloudBusy.value = false;
  }
}
function toggleCatalog() {
  closeMenus();
  window.dispatchEvent(new CustomEvent('floorplan:toggle-catalog'));
}
function openHelp() {
  closeMenus();
  window.dispatchEvent(new CustomEvent('floorplan:help'));
}
function openGuideSettings() {
  closeMenus();
  window.dispatchEvent(new CustomEvent('floorplan:guide-settings'));
}
function onKeydown(e) {
  if (e.key === 'Escape') closeMenus();
}

onMounted(() => {
  window.addEventListener('click', closeMenus);
  window.addEventListener('keydown', onKeydown);
});
onUnmounted(() => {
  window.removeEventListener('click', closeMenus);
  window.removeEventListener('keydown', onKeydown);
});
</script>
