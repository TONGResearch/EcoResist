import Phaser from 'phaser';
import { DISTRICTS } from '../data/districts';
import type { DistrictId, DistrictTelemetry, Language } from '../domain/models/types';

export interface MapStatus {
  language: Language;
  round: number;
  maxRounds: number;
  affectedDistrict?: DistrictId;
  selectedDistrict?: DistrictId;
  stability: number;
  resilience: number;
  telemetry: DistrictTelemetry[];
  view?: MapViewState;
}

export interface MapViewState {
  zoom: number;
  x: number;
  y: number;
}

export interface DistrictEffect {
  districtId: DistrictId;
  kind: 'repair' | 'power' | 'resilience' | 'emissions' | 'warning';
  label: string;
}

interface MarkerParts {
  districtId: DistrictId;
  container: Phaser.GameObjects.Container;
  ring: Phaser.GameObjects.Arc;
  halo: Phaser.GameObjects.Arc;
  core: Phaser.GameObjects.Arc;
  label: Phaser.GameObjects.Text;
  value: Phaser.GameObjects.Text;
}

export class CityMapScene extends Phaser.Scene {
  private world?: Phaser.GameObjects.Container;
  private background?: Phaser.GameObjects.Image;
  private atmosphere?: Phaser.GameObjects.Rectangle;
  private status: MapStatus = {
    language: 'zh',
    round: 1,
    maxRounds: 8,
    stability: 76,
    resilience: 54,
    telemetry: [],
  };
  private readonly markers: MarkerParts[] = [];
  private readonly riverMotes: Phaser.GameObjects.Arc[] = [];
  private readonly energyMotes: Phaser.GameObjects.Arc[] = [];
  private baseScale = 1;
  private zoom = 1;
  private isDragging = false;
  private dragDistance = 0;
  private dragPointerId?: number;
  private lastPointer = new Phaser.Math.Vector2();

  constructor() {
    super('city-map');
  }

  preload(): void {
    this.load.image('taiyuan-map', './assets/taiyuan-resilience-map.png');
  }

  create(): void {
    this.world = this.add.container(0, 0).setDepth(0);
    const world = this.world;
    this.background = this.add.image(0, 0, 'taiyuan-map').setOrigin(0.5);
    this.atmosphere = this.add.rectangle(0, 0, 10, 10, 0x041a20, 0.08).setOrigin(0);
    world.add([this.background, this.atmosphere]);

    for (let index = 0; index < 14; index += 1) {
      const mote = this.add.circle(0, 0, Phaser.Math.Between(2, 5), 0xa9f4ff, 0.36);
      mote.setData('speed', Phaser.Math.FloatBetween(10, 24));
      mote.setData('offset', Phaser.Math.FloatBetween(-0.026, 0.026));
      mote.setData('phase', Phaser.Math.FloatBetween(0, Math.PI * 2));
      this.riverMotes.push(mote);
      world.add(mote);
    }

    for (let index = 0; index < 20; index += 1) {
      const mote = this.add.circle(0, 0, Phaser.Math.Between(1, 3), 0x9df0b6, 0.7);
      mote.setData('phase', Phaser.Math.FloatBetween(0, Math.PI * 2));
      mote.setData('radius', Phaser.Math.Between(18, 62));
      this.energyMotes.push(mote);
      world.add(mote);
    }

    DISTRICTS.forEach((district) => {
      const halo = this.add.circle(0, 0, 23, district.color, 0.03).setStrokeStyle(1, district.color, 0.22);
      const ring = this.add.circle(0, 0, 16, district.color, 0.05).setStrokeStyle(2, district.color, 0.82);
      const core = this.add.circle(0, 0, 7, district.color, 1).setStrokeStyle(2, 0xffffff, 0.92);
      const label = this.add.text(0, 24, district.name.zh, {
        fontFamily: 'Inter, "Microsoft YaHei", sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#f4fbf8',
        backgroundColor: 'rgba(4, 22, 27, 0.88)',
        padding: { x: 8, y: 5 },
      }).setOrigin(0.5, 0);
      const value = this.add.text(0, 49, '—', {
        fontFamily: 'Consolas, monospace',
        fontSize: '10px',
        color: '#9db9b2',
        backgroundColor: 'rgba(4, 22, 27, 0.78)',
        padding: { x: 6, y: 3 },
      }).setOrigin(0.5, 0);
      const container = this.add.container(0, 0, [halo, ring, core, label, value]).setDepth(5).setSize(130, 78);
      container.setInteractive(new Phaser.Geom.Rectangle(-65, -24, 130, 82), Phaser.Geom.Rectangle.Contains);
      container.on('pointerover', () => {
        if (!this.isDragging) this.tweens.add({ targets: container, scale: 1.06, duration: 110 });
      });
      container.on('pointerout', () => this.tweens.add({ targets: container, scale: 1, duration: 110 }));
      container.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (this.dragDistance > 6) return;
        pointer.event.stopPropagation();
        window.dispatchEvent(new CustomEvent('ecoresist:district-selected', { detail: { districtId: district.id } }));
      });
      ring.setData('pulsePhase', district.mapY * Math.PI * 2);
      this.markers.push({ districtId: district.id, container, ring, halo, core, label, value });
      world.add(container);
    });

    this.input.on('wheel', (_pointer: Phaser.Input.Pointer, _objects: unknown, _dx: number, dy: number) => {
      this.setZoom(this.zoom + (dy > 0 ? -0.12 : 0.12));
    });
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.isDragging = true;
      this.dragDistance = 0;
      this.dragPointerId = pointer.id;
      this.lastPointer.set(pointer.x, pointer.y);
    });
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.isDragging || this.dragPointerId !== pointer.id || !pointer.isDown || !this.world) return;
      const dx = pointer.x - this.lastPointer.x;
      const dy = pointer.y - this.lastPointer.y;
      this.dragDistance += Math.abs(dx) + Math.abs(dy);
      this.lastPointer.set(pointer.x, pointer.y);
      this.world.x += dx;
      this.world.y += dy;
      this.constrainWorld();
    });
    const endDrag = () => {
      const didPan = this.dragDistance > 6;
      this.isDragging = false;
      this.dragPointerId = undefined;
      if (didPan) this.publishView();
      window.setTimeout(() => { this.dragDistance = 0; }, 0);
    };
    this.input.on('pointerup', endDrag);
    this.input.on('pointerupoutside', endDrag);

    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.layout({ width: this.scale.width, height: this.scale.height } as Phaser.Structs.Size);
    this.applyStatus();
  }

  update(time: number, delta: number): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const drift = delta / 1000;
    this.riverMotes.forEach((mote, index) => {
      const nextY = mote.y + mote.getData('speed') * drift;
      mote.y = nextY > height * 0.95 ? height * 0.04 : nextY;
      mote.x = width * (0.5 + mote.getData('offset')) + Math.sin(time * 0.0015 + index) * 5;
      mote.alpha = 0.22 + (Math.sin(time * 0.002 + mote.getData('phase')) + 1) * 0.14;
    });
    const centers = [{ x: width * 0.22, y: height * 0.2 }, { x: width * 0.25, y: height * 0.46 }];
    this.energyMotes.forEach((mote, index) => {
      const center = centers[index % centers.length];
      const phase = mote.getData('phase') + time * 0.00032 * (index % 2 === 0 ? 1 : -1);
      const radius = mote.getData('radius');
      mote.x = center.x + Math.cos(phase) * radius;
      mote.y = center.y + Math.sin(phase) * radius * 0.52;
      mote.alpha = 0.32 + (Math.sin(phase * 2) + 1) * 0.2;
    });

    // Keep marker pulses bounded. An infinitely repeated scale tween can use
    // its previous end value as the next start value in Phaser 4, causing the
    // rings to grow exponentially until they cover the whole map.
    this.markers.forEach((marker) => {
      const phase = time * 0.0022 + marker.ring.getData('pulsePhase');
      const progress = (Math.sin(phase) + 1) / 2;
      marker.ring.setScale(1 + progress * 0.55);
      marker.ring.setAlpha(0.72 - progress * 0.58);
      const haloProgress = (Math.sin(phase * 0.72 + 0.8) + 1) / 2;
      marker.halo.setScale(1 + haloProgress * 0.12);
    });
  }

  setStatus(status: MapStatus): void {
    this.status = { ...status };
    if (this.scene.isActive()) this.applyStatus();
  }

  setZoom(value: number): void {
    this.zoom = Phaser.Math.Clamp(value, 1, 2.4);
    if (!this.world) return;
    this.tweens.killTweensOf(this.world);
    this.tweens.add({
      targets: this.world,
      scale: this.baseScale * this.zoom,
      duration: 180,
      ease: 'Sine.Out',
      onUpdate: () => this.constrainWorld(),
      onComplete: () => this.publishView(),
    });
  }

  changeZoom(delta: number): void {
    this.setZoom(this.zoom + delta);
  }

  resetView(): void {
    this.zoom = 1;
    if (!this.world) return;
    this.tweens.add({
      targets: this.world,
      x: 0,
      y: 0,
      scale: this.baseScale,
      duration: 260,
      ease: 'Sine.InOut',
      onUpdate: () => this.constrainWorld(),
      onComplete: () => this.publishView(),
    });
  }

  restoreView(view: MapViewState): void {
    this.zoom = Phaser.Math.Clamp(view.zoom, 1, 2.4);
    if (!this.world) return;
    this.world.setScale(this.baseScale * this.zoom).setPosition(view.x, view.y);
    this.constrainWorld();
  }

  playDistrictEffect(effect: DistrictEffect): void {
    const marker = this.markers.find((candidate) => candidate.districtId === effect.districtId);
    if (!marker || !this.world) return;
    const color = effect.kind === 'warning' ? 0xff745f : effect.kind === 'emissions' ? 0xf3a45f : 0x71e6b1;
    for (let index = 0; index < 18; index += 1) {
      const particle = this.add.circle(marker.container.x, marker.container.y, Phaser.Math.Between(2, 5), color, 0.92);
      particle.setDepth(30);
      this.world.add(particle);
      const angle = (Math.PI * 2 * index) / 18 + Phaser.Math.FloatBetween(-0.16, 0.16);
      const distance = Phaser.Math.Between(45, 105);
      this.tweens.add({
        targets: particle,
        x: marker.container.x + Math.cos(angle) * distance,
        y: marker.container.y + Math.sin(angle) * distance,
        alpha: 0,
        scale: 0.25,
        duration: Phaser.Math.Between(700, 1150),
        ease: 'Cubic.Out',
        onComplete: () => particle.destroy(),
      });
    }
    const wave = this.add.circle(marker.container.x, marker.container.y, 18, color, 0.08).setStrokeStyle(4, color, 0.95).setDepth(29);
    this.world.add(wave);
    this.tweens.add({ targets: wave, scale: 7, alpha: 0, duration: 1300, ease: 'Sine.Out', onComplete: () => wave.destroy() });
    const label = this.add.text(marker.container.x, marker.container.y - 46, effect.label, {
      fontFamily: 'Inter, "Microsoft YaHei", sans-serif', fontSize: '16px', fontStyle: 'bold', color: '#ffffff',
      backgroundColor: 'rgba(4, 22, 27, 0.92)', padding: { x: 10, y: 6 },
    }).setOrigin(0.5).setDepth(31);
    this.world.add(label);
    this.tweens.add({ targets: label, y: label.y - 42, alpha: 0, duration: 1500, ease: 'Cubic.Out', onComplete: () => label.destroy() });
  }

  private applyStatus(): void {
    const stress = 1 - this.status.stability / 100;
    this.atmosphere?.setFillStyle(stress > 0.55 ? 0x351319 : 0x041a20, 0.06 + stress * 0.2);
    this.markers.forEach((marker) => {
      const definition = DISTRICTS.find((district) => district.id === marker.districtId);
      const telemetry = this.status.telemetry.find((item) => item.districtId === marker.districtId);
      if (!definition) return;
      const active = marker.districtId === this.status.affectedDistrict;
      const selected = marker.districtId === this.status.selectedDistrict;
      const criticalColor = telemetry && telemetry.risk >= 70 ? 0xff655f : 0xffa55f;
      const color = active ? criticalColor : definition.color;
      marker.label.setText(definition.name[this.status.language]);
      marker.value.setText(telemetry ? `${this.status.language === 'zh' ? '风险' : 'RISK'} ${Math.round(telemetry.risk)} · ${telemetry.reserve >= 0 ? '+' : ''}${telemetry.reserve} MW` : '—');
      marker.value.setColor(active ? '#ffc4ad' : '#9db9b2');
      marker.core.setRadius(active ? 10 : selected ? 9 : 7).setFillStyle(color, 1);
      marker.ring.setStrokeStyle(active ? 4 : selected ? 3 : 2, selected ? 0xffffff : color, 1);
      marker.halo.setStrokeStyle(active ? 3 : 1, color, active ? 0.9 : 0.25).setFillStyle(color, active ? 0.13 : 0.03);
      marker.container.setDepth(active || selected ? 12 : 5);
      marker.label.setStyle({ backgroundColor: active ? 'rgba(116, 35, 23, 0.94)' : selected ? 'rgba(19, 74, 65, 0.94)' : 'rgba(4, 22, 27, 0.88)' });
    });
  }

  private layout(gameSize: Phaser.Structs.Size): void {
    const width = gameSize.width;
    const height = gameSize.height;
    if (!width || !height || !this.background || !this.atmosphere || !this.world) return;
    const texture = this.textures.get('taiyuan-map').getSourceImage() as HTMLImageElement;
    this.baseScale = Math.max(width / texture.width, height / texture.height);
    this.world.setPosition(0, 0).setScale(this.baseScale * this.zoom);
    this.background.setPosition(width / (2 * this.baseScale), height / (2 * this.baseScale));
    this.atmosphere.setSize(width / this.baseScale, height / this.baseScale);
    this.markers.forEach((marker) => {
      const district = DISTRICTS.find((candidate) => candidate.id === marker.districtId);
      if (!district) return;
      marker.container.setPosition((width * district.mapX) / this.baseScale, (height * district.mapY) / this.baseScale);
    });
    this.riverMotes.forEach((mote, index) => mote.setPosition((width * (0.5 + mote.getData('offset'))) / this.baseScale, (height * (0.08 + (index / 14) * 0.82)) / this.baseScale));
    this.constrainWorld();
  }

  private constrainWorld(): void {
    if (!this.world) return;
    const scaledWidth = this.scale.width * this.zoom;
    const scaledHeight = this.scale.height * this.zoom;
    const minX = Math.min(0, this.scale.width - scaledWidth);
    const minY = Math.min(0, this.scale.height - scaledHeight);
    this.world.x = Phaser.Math.Clamp(this.world.x, minX, 0);
    this.world.y = Phaser.Math.Clamp(this.world.y, minY, 0);
  }

  private publishView(): void {
    if (!this.world) return;
    window.dispatchEvent(new CustomEvent('ecoresist:map-view', {
      detail: { zoom: this.zoom, x: this.world.x, y: this.world.y } satisfies MapViewState,
    }));
  }
}
