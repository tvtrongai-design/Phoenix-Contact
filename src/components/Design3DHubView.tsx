import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  Film,
  ImagePlus,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { ZONE_TRADES } from '../data/pxcProjectData';
import {
  FloorZone,
  ProjectState,
  ZoneDesignAsset,
  ZoneTradeKey,
} from '../types';
import {
  DEFAULT_LAYER_VISIBILITY,
  LayerVisibilityMap,
  SceneCameraPreset,
  SceneLayerKey,
  ThreeDSceneController,
  ThreeDViewMode,
  createPxcFloorScene,
} from '../three/pxcFloorScene';
import { authFetch } from '../utils/authSession';
import { getPinnedPhotos } from '../utils/siteSync';
import { SitePhotoPlaceholderVisual, compressSitePhotoFile } from './SitePhotoCard';

const LAYER_CONTROLS: Array<{
  key: SceneLayerKey;
  label: string;
  dotColor: string;
}> = [
  { key: 'walls', label: 'Tường & Vách', dotColor: '#64748b' },
  { key: 'flooring', label: 'Sàn & Trunking', dotColor: '#d97706' },
  { key: 'doors', label: 'Vách kính & Cửa', dotColor: '#0891b2' },
  { key: 'ceiling', label: 'Trần & Nắp thăm', dotColor: '#94a3b8' },
  { key: 'lighting', label: 'Đèn, Điện & Exit', dotColor: '#0284c7' },
  { key: 'hvac', label: 'Gió cấp/hồi (ACMV)', dotColor: '#0ea5e9' },
  { key: 'fire', label: 'Sprinkler & Báo cháy', dotColor: '#dc2626' },
  { key: 'furniture', label: 'Nội thất & Tủ kệ', dotColor: '#0098A1' },
];

interface Design3DHubViewProps {
  state: ProjectState;
  readOnly?: boolean;
  canEditMaster?: boolean;
  onUpdateZoneTrade: (zoneId: string, trade: ZoneTradeKey, value: number) => void;
  onAddDesignAsset: (asset: Omit<ZoneDesignAsset, 'id'>) => void;
  onRemoveDesignAsset: (assetId: string) => void;
}

function buildDefaultPromptForZone(zone: FloorZone): string {
  return `Photorealistic interior architectural 3D visualization of "${zone.name}" (${zone.areaM2} m², ceiling height ${zone.ceilingHeightMm}mm) at Phoenix Contact R&D Center, OneHub Saigon. Materials: ${zone.floorFinish}, ${zone.ceilingFinish}. Key elements: ${zone.keyElements}. Crisp daylight architectural photography, Phoenix Contact teal (#0098A1) subtle brand accents, clean engineering aesthetic.`;
}

function buildDefaultVideoPromptForZone(zone: FloorZone): string {
  return `Smooth architectural 3D walkthrough inside "${zone.name}" at Phoenix Contact R&D Center. Camera glides steadily at eye level showcasing ${zone.floorFinish}, ${zone.ceilingFinish}, and ${zone.keyElements}. Natural soft daylight, crisp 720p architectural presentation.`;
}

export const Design3DHubView: React.FC<Design3DHubViewProps> = ({
  state,
  readOnly = false,
  canEditMaster = true,
  onUpdateZoneTrade,
  onAddDesignAsset,
  onRemoveDesignAsset,
}) => {
  const [selectedZoneId, setSelectedZoneId] = useState<string>(
    state.zones.find((z) => z.id === 'z-08')?.id ?? state.zones[0]?.id ?? 'z-01'
  );
  const [viewMode, setViewMode] = useState<ThreeDViewMode>('design');
  const [layerVisibility, setLayerVisibility] = useState<LayerVisibilityMap>(
    () => ({ ...DEFAULT_LAYER_VISIBILITY })
  );
  const [showPhoenixFurniture, setShowPhoenixFurniture] = useState(true);
  const [dockOpen, setDockOpen] = useState(true);
  const [showZoneQuickCard, setShowZoneQuickCard] = useState(false);
  const [isExpanded3D, setIsExpanded3D] = useState(false);

  // AI Media Studio state
  const [studioMode, setStudioMode] = useState<'image' | 'video_text' | 'video_animate'>('image');
  const [imagePrompt, setImagePrompt] = useState<string>(() =>
    buildDefaultPromptForZone(
      state.zones.find((z) => z.id === 'z-08') ?? state.zones[0]
    )
  );
  const [imageSource, setImageSource] = useState<string>('');
  const [imageAspect, setImageAspect] = useState<'16:9' | '4:3' | '1:1' | '9:16'>('16:9');
  const [generatedImage, setGeneratedImage] = useState<string>('');
  const [imageBusy, setImageBusy] = useState(false);

  const [videoPrompt, setVideoPrompt] = useState<string>(() =>
    buildDefaultVideoPromptForZone(
      state.zones.find((z) => z.id === 'z-08') ?? state.zones[0]
    )
  );
  const [animateSourceImage, setAnimateSourceImage] = useState<string>('');
  const [videoAspect, setVideoAspect] = useState<'16:9' | '9:16'>('16:9');
  const [videoDuration, setVideoDuration] = useState<'6s' | '10s'>('6s');
  const [generatedVideo, setGeneratedVideo] = useState<string>('');
  const [videoBusy, setVideoBusy] = useState(false);

  const [studioError, setStudioError] = useState<string | null>(null);
  const [previewAsset, setPreviewAsset] = useState<ZoneDesignAsset | null>(null);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<ThreeDSceneController | null>(null);
  const imageUploadRef = useRef<HTMLInputElement | null>(null);
  const animateUploadRef = useRef<HTMLInputElement | null>(null);

  const selectedZone = useMemo(
    () => state.zones.find((z) => z.id === selectedZoneId) ?? state.zones[0],
    [state.zones, selectedZoneId]
  );

  const pinnedPhotos = useMemo(
    () => getPinnedPhotos(state.dailyLogs, state.zones),
    [state.dailyLogs, state.zones]
  );

  const selectedPin = useMemo(
    () => pinnedPhotos.find((p) => p.photo.id === selectedPinId) ?? null,
    [pinnedPhotos, selectedPinId]
  );

  const pinnedPhotosRef = useRef(pinnedPhotos);
  pinnedPhotosRef.current = pinnedPhotos;

  // Sync prompt defaults cleanly when user picks a different room
  useEffect(() => {
    if (!selectedZone) return;
    setImagePrompt(buildDefaultPromptForZone(selectedZone));
    setVideoPrompt(buildDefaultVideoPromptForZone(selectedZone));
  }, [selectedZone?.id]);

  // Mount Three.js 3D Floor Twin once
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const ctrl = createPxcFloorScene(mountEl, state.zones, {
      initialSelectedZoneId: selectedZoneId,
      initialPinnedPhotos: pinnedPhotos,
      initialLayers: layerVisibility,
      initialShowPhoenixFurniture: showPhoenixFurniture,
      onSelectZone: (zid) => {
        setSelectedZoneId(zid);
        setSelectedPinId(null);
        ctrl.focusZone(zid);
      },
      onSelectPhotoPin: (photoId) => {
        setSelectedPinId(photoId);
        const matched = pinnedPhotosRef.current.find((p) => p.photo.id === photoId);
        if (matched?.resolvedZoneId) {
          setSelectedZoneId(matched.resolvedZoneId);
        }
      },
    });
    controllerRef.current = ctrl;

    return () => {
      ctrl.dispose();
      controllerRef.current = null;
    };
    // Intentionally mount once on component lifecycle
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push live trade updates, photo pins, layer filters & mode changes to Three.js controller
  useEffect(() => {
    controllerRef.current?.setZones(state.zones);
  }, [state.zones]);

  useEffect(() => {
    controllerRef.current?.setPinnedPhotos(pinnedPhotos);
  }, [pinnedPhotos]);

  useEffect(() => {
    controllerRef.current?.setSelectedZone(selectedZoneId);
  }, [selectedZoneId]);

  useEffect(() => {
    controllerRef.current?.setViewMode(viewMode);
  }, [viewMode]);

  useEffect(() => {
    controllerRef.current?.setLayerVisibility(layerVisibility);
  }, [layerVisibility]);

  useEffect(() => {
    controllerRef.current?.setPhoenixFurnitureVisible(showPhoenixFurniture);
  }, [showPhoenixFurniture]);

  const applyLayerPreset = (preset: 'all' | 'floor_walls' | 'arch' | 'mep_ceil') => {
    if (preset === 'all') {
      setLayerVisibility({ ...DEFAULT_LAYER_VISIBILITY });
    } else if (preset === 'floor_walls') {
      setLayerVisibility({
        walls: true,
        flooring: true,
        doors: true,
        ceiling: false,
        lighting: false,
        hvac: false,
        fire: false,
        furniture: true,
      });
    } else if (preset === 'arch') {
      setLayerVisibility({
        walls: true,
        flooring: true,
        doors: true,
        ceiling: true,
        lighting: false,
        hvac: false,
        fire: false,
        furniture: false,
      });
    } else {
      setLayerVisibility({
        walls: true,
        flooring: false,
        doors: false,
        ceiling: true,
        lighting: true,
        hvac: true,
        fire: true,
        furniture: false,
      });
    }
  };

  const toggleSingleLayer = (key: SceneLayerKey) => {
    setLayerVisibility((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCameraPreset = (preset: SceneCameraPreset) => {
    controllerRef.current?.focusCameraPreset(preset);
  };

  const handleSelectZoneAndFocus = (zoneId: string) => {
    setSelectedZoneId(zoneId);
    controllerRef.current?.focusZone(zoneId);
  };

  const handleCapture3DSnapshot = (target: 'save' | 'edit_image' | 'animate_video') => {
    if (!controllerRef.current || !selectedZone) return;
    const dataUrl = controllerRef.current.captureSnapshot();
    if (!dataUrl) return;
    const nowStr = new Date().toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    if (target === 'save') {
      if (readOnly) return;
      onAddDesignAsset({
        zoneId: selectedZone.id,
        kind: 'snapshot_3d',
        title: `Ảnh chụp mô hình 3D · ${selectedZone.name}`,
        prompt: `Chế độ hiển thị ${viewMode} · Tiến độ ${selectedZone.progress}%`,
        mediaUrl: dataUrl,
        mimeType: 'image/png',
        createdAt: nowStr,
      });
    } else if (target === 'edit_image') {
      setImageSource(dataUrl);
      setStudioMode('image');
      setImagePrompt(
        `Transform this 3D architectural model view of "${selectedZone.name}" (${selectedZone.floorFinish}, ${selectedZone.ceilingFinish}) into a photorealistic interior architectural render while keeping the exact room proportions and furniture layout.`
      );
    } else {
      setAnimateSourceImage(dataUrl);
      setStudioMode('video_animate');
      setVideoPrompt(
        `Smooth architectural camera walkthrough moving gently forward inside this 3D view of ${selectedZone.name}, subtle daylight lighting enhancement.`
      );
    }
  };

  const handleUploadForImageEdit = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressSitePhotoFile(file);
      setImageSource(url);
    } catch {
      setStudioError('Không đọc được tệp ảnh tải lên.');
    }
    e.target.value = '';
  };

  const handleUploadForAnimate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressSitePhotoFile(file);
      setAnimateSourceImage(url);
    } catch {
      setStudioError('Không đọc được tệp ảnh tải lên.');
    }
    e.target.value = '';
  };

  const handleGenerateOrEditImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !imagePrompt.trim() || !selectedZone) return;
    setStudioError(null);
    setImageBusy(true);
    try {
      const resp = await authFetch('/api/ai/design-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: imagePrompt,
          sourceImage: imageSource || undefined,
          aspectRatio: imageAspect,
        }),
      });
      const json = (await resp.json()) as { imageDataUrl?: string; error?: string };
      if (!resp.ok || !json.imageDataUrl) {
        throw new Error(json.error || 'Không tạo được ảnh thiết kế.');
      }
      setGeneratedImage(json.imageDataUrl);
      const nowStr = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      onAddDesignAsset({
        zoneId: selectedZone.id,
        kind: 'ai_render',
        title: `${imageSource ? 'Chỉnh sửa ảnh 3D' : 'Phối cảnh AI 3D'} · ${selectedZone.name}`,
        prompt: imagePrompt.trim(),
        mediaUrl: json.imageDataUrl,
        mimeType: 'image/png',
        aspectRatio: imageAspect,
        createdAt: nowStr,
      });
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Lỗi kết nối dịch vụ tạo ảnh.');
    } finally {
      setImageBusy(false);
    }
  };

  const handleGenerateVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !selectedZone) return;
    if (studioMode === 'video_animate' && !animateSourceImage) {
      setStudioError('Vui lòng chọn hoặc chụp ảnh 3D làm khung hình đầu cho video.');
      return;
    }
    if (!videoPrompt.trim()) {
      setStudioError('Vui lòng nhập mô tả chuyển động video.');
      return;
    }

    setStudioError(null);
    setVideoBusy(true);
    try {
      const endpoint =
        studioMode === 'video_animate' ? '/api/ai/animate-image' : '/api/ai/video-from-text';
      const bodyPayload =
        studioMode === 'video_animate'
          ? {
              imageDataUrl: animateSourceImage,
              prompt: videoPrompt,
              aspectRatio: videoAspect,
              duration: videoDuration,
            }
          : {
              prompt: videoPrompt,
              aspectRatio: videoAspect,
              duration: videoDuration,
            };

      const resp = await authFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const json = (await resp.json()) as {
        videoDataUrl?: string;
        mimeType?: string;
        error?: string;
      };
      if (!resp.ok || !json.videoDataUrl) {
        throw new Error(json.error || 'Không tạo được video diễn họa.');
      }
      setGeneratedVideo(json.videoDataUrl);
      const nowStr = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      onAddDesignAsset({
        zoneId: selectedZone.id,
        kind: studioMode === 'video_animate' ? 'video_animate' : 'video_text',
        title: `${
          studioMode === 'video_animate' ? 'Video diễn họa từ ảnh' : 'Video 3D Walkthrough'
        } · ${selectedZone.name}`,
        prompt: videoPrompt.trim(),
        mediaUrl: json.videoDataUrl,
        mimeType: json.mimeType || 'video/mp4',
        aspectRatio: videoAspect,
        createdAt: nowStr,
      });
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Lỗi kết nối dịch vụ tạo video.');
    } finally {
      setVideoBusy(false);
    }
  };

  const zoneAssets = useMemo(
    () => (state.designAssets ?? []).filter((a) => a.zoneId === selectedZone?.id),
    [state.designAssets, selectedZone?.id]
  );

  return (
    <div className="space-y-5">
      {/* Top Zone Switcher Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-white px-3.5 py-3 sm:px-5">
        <div className="flex items-start gap-2.5 sm:items-center">
          <Box className="mt-0.5 h-4 w-4 shrink-0 text-[#0098A1] sm:mt-0" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Mô hình 3D Tầng 6 OneHub Saigon &amp; Hồ sơ từng Khu vực
            </h2>
            <p className="hidden text-xs text-slate-500 sm:block">
              Nhấp trực tiếp vào từng phòng trên mô hình 3D hoặc thanh chọn bên phải để xem thiết kế &amp; cập nhật tiến độ
            </p>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <select
            value={selectedZone?.id}
            onChange={(e) => handleSelectZoneAndFocus(e.target.value)}
            className="h-10 min-w-0 flex-1 border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-[#0098A1] focus:outline-none sm:h-8 sm:flex-none"
          >
            {state.zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.code} · {z.name} ({z.areaM2}m² · {z.progress}%)
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setIsExpanded3D((v) => !v)}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:h-8 sm:px-2.5"
          >
            {isExpanded3D ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Thu gọn</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Mở rộng 3D</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Full-Width Interactive Three.js 3D Stage (Dock moves below canvas on <md so 3D view stays unobstructed) */}
      <section className="relative w-full border border-slate-200 bg-white md:border-0 md:bg-transparent">
        <div
          className={`relative w-full overflow-hidden bg-[#eef2f5] transition-all md:border md:border-slate-200 ${
            isExpanded3D
              ? 'h-[70vh] min-h-[420px] md:h-[78vh] md:min-h-[600px]'
              : 'h-[48vh] min-h-[340px] md:h-[58vh] md:min-h-[460px]'
          }`}
        >
          {/* Dedicated empty WebGL mount div */}
          <div ref={canvasMountRef} className="absolute inset-0" />

          {/* 3D Photo Beacon Card (Bottom-inset on small phones, Top-Right on desktop) */}
          {selectedPin && (
            <div className="pointer-events-auto absolute inset-x-2.5 bottom-2.5 z-10 border border-slate-300 bg-white p-2.5 shadow-xs sm:inset-x-auto sm:top-3 sm:right-3 sm:bottom-auto sm:w-64 sm:p-3">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate font-mono font-semibold text-emerald-700">
                  Ghim Ảnh 3D · ({selectedPin.meterX}m, {selectedPin.meterZ}m)
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedPinId(null)}
                  className="px-1.5 py-0.5 font-medium text-slate-500 hover:text-slate-900"
                >
                  Đóng
                </button>
              </div>
              <div className="mt-2 h-24 w-full overflow-hidden border border-slate-200 bg-slate-100 sm:h-28">
                {selectedPin.photo.url ? (
                  <img
                    src={selectedPin.photo.url}
                    alt={selectedPin.photo.caption}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <SitePhotoPlaceholderVisual
                    variant={selectedPin.photo.placeholderVariant ?? 'partition'}
                    zone={selectedPin.resolvedZoneName}
                    capturedAt={selectedPin.photo.capturedAt}
                  />
                )}
              </div>
              <p className="mt-1.5 line-clamp-2 text-[11px] font-medium text-slate-800">
                {selectedPin.photo.caption}
              </p>
              {selectedPin.photo.url && (
                <div className="mt-2 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setImageSource(selectedPin.photo.url!);
                      setStudioMode('image');
                    }}
                    className="min-h-[34px] flex-1 bg-[#0098A1] py-1 text-[11px] font-medium text-white hover:bg-[#007780] sm:min-h-0 sm:text-[10px]"
                  >
                    Sửa ảnh AI
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAnimateSourceImage(selectedPin.photo.url!);
                      setStudioMode('video_animate');
                    }}
                    className="min-h-[34px] flex-1 border border-slate-300 bg-slate-50 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 sm:min-h-0 sm:text-[10px]"
                  >
                    Diễn họa Video
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Collapsible 3D Control Dock (Below canvas on mobile <md, floating inside bottom on md+) */}
        <div className="border-t border-slate-200 bg-white md:pointer-events-auto md:absolute md:right-3 md:bottom-3 md:left-3 md:z-10 md:flex md:justify-center md:border-t-0 md:bg-transparent">
          <div className="w-full bg-white md:max-w-5xl md:border md:border-slate-300 md:shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px] md:py-1.5">
              <span className="font-medium text-slate-600">
                <span className="md:hidden">
                  1 ngón xoay · 2 ngón thu/phóng · Chạm phòng hoặc ghim
                </span>
                <span className="hidden md:inline">
                  Kéo chuột trái để xoay · Cuộn để thu/phóng · Chuột phải để dịch chuyển · Nhấp phòng hoặc ghim để xem chi tiết
                </span>
              </span>
              <button
                type="button"
                onClick={() => setDockOpen((v) => !v)}
                className="inline-flex min-h-[32px] items-center gap-1 font-semibold text-[#007780] hover:underline md:min-h-0"
              >
                {dockOpen ? (
                  <>
                    Ẩn điều khiển <ChevronDown className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    Mở điều khiển 3D &amp; Lớp <ChevronUp className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>

            {dockOpen && (
              <div className="space-y-2.5 border-t border-slate-200 px-3 py-2.5 text-xs md:space-y-2 md:py-2">
                {/* Row 1: View Mode + Camera Presets + Snapshot */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-1">
                    {(
                      [
                        { id: 'design', label: 'Thiết kế 3D Hoàn thiện', short: 'Thiết kế 3D' },
                        { id: 'progress', label: 'Thi công Thực tế theo Lớp', short: 'Thi công Thực tế' },
                        { id: 'exploded', label: 'Tách 3 tầng Trần & M&E', short: 'Tách 3 tầng M&E' },
                        { id: 'heatmap', label: 'Bản đồ Nhiệt Tiến độ', short: 'Nhiệt Tiến độ' },
                      ] as Array<{ id: ThreeDViewMode; label: string; short: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setViewMode(m.id)}
                        className={`min-h-[36px] px-2.5 text-[11px] font-medium transition-colors md:min-h-0 md:h-7 ${
                          viewMode === m.id
                            ? 'bg-[#0098A1] text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="md:hidden">{m.short}</span>
                        <span className="hidden md:inline">{m.label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto sm:gap-1">
                    {(
                      [
                        { id: 'overview', label: 'Toàn cảnh 43.8m' },
                        { id: 'entrance_fd01', label: 'Lễ tân FD-01' },
                        { id: 'manager_gd05', label: 'Kính cong GD-05' },
                        { id: 'lab_mep', label: 'Lab ESD & M&E' },
                        { id: 'meeting_gd05', label: 'Họp WD-01' },
                      ] as Array<{ id: SceneCameraPreset; label: string }>
                    ).map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => handleCameraPreset(cam.id)}
                        className="inline-flex min-h-[34px] items-center gap-1 border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 md:min-h-0 md:h-7 md:px-2"
                      >
                        {cam.id === 'overview' && <RotateCcw className="h-3 w-3" />}
                        {cam.label}
                      </button>
                    ))}
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => handleCapture3DSnapshot('save')}
                        className="inline-flex min-h-[34px] items-center gap-1 border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 md:min-h-0 md:h-7 md:px-2"
                      >
                        <Camera className="h-3 w-3 text-[#0098A1]" />
                        Lưu ảnh 3D
                      </button>
                    )}
                    {selectedZone && (
                      <button
                        type="button"
                        onClick={() => setShowZoneQuickCard((v) => !v)}
                        className={`inline-flex min-h-[34px] items-center gap-1 border px-2.5 text-[11px] font-medium transition-colors md:min-h-0 md:h-7 md:px-2 ${
                          showZoneQuickCard
                            ? 'border-[#0098A1] bg-[#E6F6F7] text-[#006B72]'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Wand2 className="h-3 w-3 text-[#0098A1]" />
                        {selectedZone.code} · AI góc 3D
                      </button>
                    )}
                  </div>
                </div>

                {showZoneQuickCard && selectedZone && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-2.5 py-2">
                    <div className="min-w-0 text-[11px]">
                      <span className="font-mono font-semibold text-[#007780]">
                        {selectedZone.code} · {selectedZone.areaM2}m² · CH {selectedZone.ceilingHeightMm}mm
                      </span>
                      <span className="mx-1.5 text-slate-300">·</span>
                      <span className="font-semibold text-slate-900">{selectedZone.name}</span>
                      <span className="ml-2 font-mono font-semibold text-slate-700">
                        ({selectedZone.progress}%)
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCapture3DSnapshot('edit_image')}
                        className="inline-flex h-8 items-center gap-1 bg-[#0098A1] px-2.5 text-[11px] font-medium text-white hover:bg-[#007780] md:h-6 md:px-2"
                      >
                        <Wand2 className="h-3 w-3" />
                        Render AI từ góc 3D này
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCapture3DSnapshot('animate_video')}
                        className="inline-flex h-8 items-center gap-1 border border-slate-300 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 md:h-6 md:px-2"
                      >
                        <Film className="h-3 w-3" />
                        Tạo Video từ góc 3D
                      </button>
                    </div>
                  </div>
                )}

                {/* Row 2: Layer Filters */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-1">
                    <span className="mr-1 text-[11px] font-semibold text-slate-500">Lọc Lớp 3D:</span>
                    <button
                      type="button"
                      onClick={() => applyLayerPreset('all')}
                      className="min-h-[32px] border border-slate-200 bg-slate-50 px-2.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 md:min-h-0 md:h-6 md:px-2"
                    >
                      Toàn bộ
                    </button>
                    <button
                      type="button"
                      onClick={() => applyLayerPreset('floor_walls')}
                      title="Hiển thị sàn, vách ngăn, cửa đi, vách kính trong & vách kính mặt ngoài (ẩn trần & M&E)"
                      className="min-h-[32px] border border-slate-200 bg-slate-50 px-2.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 md:min-h-0 md:h-6 md:px-2"
                    >
                      Sàn &amp; Vách
                    </button>
                    <button
                      type="button"
                      onClick={() => applyLayerPreset('arch')}
                      className="min-h-[32px] border border-slate-200 bg-slate-50 px-2.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 md:min-h-0 md:h-6 md:px-2"
                    >
                      Hoàn thiện KT
                    </button>
                    <button
                      type="button"
                      onClick={() => applyLayerPreset('mep_ceil')}
                      className="min-h-[32px] border border-slate-200 bg-slate-50 px-2.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 md:min-h-0 md:h-6 md:px-2"
                    >
                      Trần &amp; M&amp;E
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPhoenixFurniture((v) => !v)}
                      title="Ẩn/Hiện bàn ghế văn phòng, phòng họp, ghế relax, quầy lễ tân (phạm vi nội thất Phoenix cung cấp)"
                      className={`inline-flex min-h-[32px] items-center gap-1 border px-2.5 text-[10px] font-semibold transition-colors md:min-h-0 md:h-6 md:px-2 ${
                        showPhoenixFurniture
                          ? 'border-[#0098A1] bg-[#E6F6F7] text-[#006B72]'
                          : 'border-amber-300 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {showPhoenixFurniture ? (
                        <Eye className="h-3 w-3 shrink-0" />
                      ) : (
                        <EyeOff className="h-3 w-3 shrink-0" />
                      )}
                      {showPhoenixFurniture ? 'Nội thất Phoenix: Hiện' : 'Nội thất Phoenix: Ẩn'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-1">
                    {LAYER_CONTROLS.map((layer) => {
                      const active = layerVisibility[layer.key];
                      return (
                        <button
                          key={layer.key}
                          type="button"
                          onClick={() => toggleSingleLayer(layer.key)}
                          className={`inline-flex min-h-[32px] items-center gap-1.5 border px-2 text-[10px] font-medium transition-colors md:min-h-0 md:h-6 ${
                            active
                              ? 'border-[#0098A1]/50 bg-[#E6F6F7] text-[#006B72]'
                              : 'border-slate-200 bg-white text-slate-400 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className="inline-block h-2 w-2 shrink-0"
                            style={{ backgroundColor: active ? layer.dotColor : '#cbd5e1' }}
                          />
                          {layer.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Row 3: MEP & Finish Color Legend */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-1.5 text-[10px] text-slate-500">
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-2 w-2 bg-[#0284c7]" /> Miệng gió cấp (SAD) &amp; Máng cáp
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-2 w-2 bg-[#d97706]" /> Miệng gió hồi (RAD) / Băng đồng ESD
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-2 w-2 bg-[#dc2626]" /> Sprinkler / Đầu báo cháy
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-2 w-2 bg-[#10b981]" /> Đèn EXIT
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-2 w-2 bg-[#94a3b8]" /> Trunking &amp; Nẹp sàn
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Selected Zone 3D Dossier + AI Design Render & Walkthrough Video Studio */}
      {selectedZone && (
        <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left: Zone Technical Spec & 8-Trade Live Sync */}
          <div className="flex flex-col border border-slate-200 bg-white xl:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <div className="font-mono text-xs font-semibold text-[#007780]">
                  HỒ SƠ KHU VỰC {selectedZone.code}
                </div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {selectedZone.name} · {selectedZone.areaM2} m²
                </h3>
              </div>
              <span className="font-mono text-lg font-semibold text-slate-900">
                {selectedZone.progress}%
              </span>
            </div>

            <div className="p-3.5 sm:p-5 text-xs">
              <div className="grid grid-cols-2 gap-3 border-b border-slate-100 pb-3">
                <div>
                  <span className="text-slate-500">Kích thước (A-02):</span>
                  <div className="mt-0.5 font-mono font-medium text-slate-800">
                    {selectedZone.boundsM.w}m × {selectedZone.boundsM.d}m · CH{' '}
                    {selectedZone.ceilingHeightMm}mm
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Hoàn thiện sàn / trần:</span>
                  <div className="mt-0.5 font-medium text-slate-800">
                    {selectedZone.floorFinish} · {selectedZone.ceilingFinish}
                  </div>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500">Hạng mục thiết kế đặc thù:</span>
                  <p className="mt-0.5 leading-relaxed text-slate-700">
                    {selectedZone.keyElements}
                  </p>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                    <Layers className="h-3.5 w-3.5 text-[#0098A1]" />
                    Cập nhật Tiến độ 8 Bộ môn (Đồng bộ 3D)
                  </span>
                </div>
                <div className="space-y-3 sm:space-y-2.5">
                  {ZONE_TRADES.map((tr) => {
                    const val = selectedZone.tradeProgress[tr.key] ?? 0;
                    return (
                      <div key={tr.key} className="grid grid-cols-12 items-center gap-2">
                        <span className="col-span-5 truncate text-slate-700" title={tr.label}>
                          {tr.shortLabel}
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          disabled={readOnly}
                          value={val}
                          onChange={(e) =>
                            !readOnly &&
                            onUpdateZoneTrade(selectedZone.id, tr.key, Number(e.target.value))
                          }
                          className="col-span-5 h-6 accent-[#0098A1] disabled:cursor-not-allowed disabled:opacity-60 sm:h-1.5"
                        />
                        <span className="col-span-2 text-right font-mono font-semibold text-slate-800">
                          {val}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Right: AI 3D Render / Image Edit + Video Walkthrough Generator */}
          <div className="flex flex-col border border-slate-200 bg-white xl:col-span-7">
            <div className="border-b border-slate-200 px-3.5 py-3 sm:px-5">
              <div className="grid grid-cols-3 gap-1 border border-slate-200 bg-slate-50 p-0.5 text-xs sm:inline-flex">
                <button
                  type="button"
                  onClick={() => setStudioMode('image')}
                  className={`flex min-h-[38px] items-center justify-center gap-1 px-2 py-1.5 font-medium sm:min-h-0 sm:px-3 ${
                    studioMode === 'image'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#0098A1]" />
                  <span className="truncate">Ảnh 3D</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStudioMode('video_text')}
                  className={`flex min-h-[38px] items-center justify-center gap-1 px-2 py-1.5 font-medium sm:min-h-0 sm:px-3 ${
                    studioMode === 'video_text'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Film className="h-3.5 w-3.5 shrink-0 text-[#0098A1]" />
                  <span className="truncate">Video Text</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStudioMode('video_animate')}
                  className={`flex min-h-[38px] items-center justify-center gap-1 px-2 py-1.5 font-medium sm:min-h-0 sm:px-3 ${
                    studioMode === 'video_animate'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ImagePlus className="h-3.5 w-3.5 shrink-0 text-[#0098A1]" />
                  <span className="truncate">Ảnh → Video</span>
                </button>
              </div>
            </div>

            <div className="p-3.5 text-xs sm:p-5">
              {studioError && (
                <div className="mb-3 border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                  {studioError}
                </div>
              )}

              {/* Mode 1: Create & Edit 3D Images */}
              {studioMode === 'image' && (
                <form onSubmit={handleGenerateOrEditImage} className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-slate-700">
                      Ảnh tham chiếu để chỉnh sửa / nâng cấp 3D (Tùy chọn):
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCapture3DSnapshot('edit_image')}
                        className="inline-flex h-7 items-center gap-1 border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Camera className="h-3 w-3 text-[#0098A1]" />
                        Chụp khung hình 3D
                      </button>
                      <button
                        type="button"
                        onClick={() => imageUploadRef.current?.click()}
                        className="inline-flex h-7 items-center gap-1 border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Upload className="h-3 w-3" />
                        Tải ảnh hiện trường
                      </button>
                      {imageSource && (
                        <button
                          type="button"
                          onClick={() => setImageSource('')}
                          className="h-7 px-2 text-[11px] text-red-600 hover:underline"
                        >
                          Bỏ ảnh gốc
                        </button>
                      )}
                      <input
                        ref={imageUploadRef}
                        type="file"
                        accept="image/*"
                        onChange={handleUploadForImageEdit}
                        className="hidden"
                      />
                    </div>
                  </div>

                  {imageSource && (
                    <div className="flex items-center gap-3 border border-slate-200 bg-slate-50 p-2">
                      <img
                        src={imageSource}
                        alt="Ảnh nguồn chỉnh sửa"
                        className="h-16 w-28 border border-slate-200 object-cover"
                      />
                      <div className="text-[11px] text-slate-600">
                        Chế độ <strong>Chỉnh sửa / Nâng cấp Ảnh</strong> đang bật — AI sẽ giữ bố cục ảnh gốc và áp dụng yêu cầu thiết kế bên dưới.
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block font-medium text-slate-700">
                      Mô tả phối cảnh 3D hoặc yêu cầu chỉnh sửa cho {selectedZone.name}
                    </label>
                    <textarea
                      rows={3}
                      value={imagePrompt}
                      onChange={(e) => setImagePrompt(e.target.value)}
                      className="mt-1 w-full border border-slate-200 p-2.5 text-slate-800 focus:border-[#0098A1] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-600">Tỷ lệ khung:</span>
                      {(['16:9', '4:3', '1:1', '9:16'] as const).map((ar) => (
                        <button
                          key={ar}
                          type="button"
                          onClick={() => setImageAspect(ar)}
                          className={`border px-2 py-1 font-mono text-[11px] ${
                            imageAspect === ar
                              ? 'border-[#0098A1] bg-[#E6F6F7] font-semibold text-[#006B72]'
                              : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {ar}
                        </button>
                      ))}
                    </div>

                    <button
                      type="submit"
                      disabled={imageBusy || readOnly}
                      className="inline-flex h-10 w-full items-center justify-center gap-1.5 bg-[#0098A1] px-4 font-medium text-white hover:bg-[#007780] disabled:opacity-60 sm:h-8 sm:w-auto"
                    >
                      {imageBusy ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Đang tạo ảnh 3D...
                        </>
                      ) : (
                        <>
                          <Wand2 className="h-3.5 w-3.5" />
                          {imageSource ? 'Chỉnh sửa ảnh thiết kế' : 'Tạo phối cảnh 3D AI'}
                        </>
                      )}
                    </button>
                  </div>

                  {generatedImage && (
                    <div className="mt-3 border border-slate-200 bg-slate-50 p-3">
                      <img
                        src={generatedImage}
                        alt="Kết quả ảnh 3D AI"
                        className="max-h-72 w-full border border-slate-200 bg-white object-contain"
                      />
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-emerald-700">
                          Đã tự động lưu vào Hồ sơ 3D khu vực {selectedZone.name}.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setAnimateSourceImage(generatedImage);
                            setStudioMode('video_animate');
                          }}
                          className="inline-flex items-center gap-1 font-medium text-[#007780] hover:underline"
                        >
                          <Film className="h-3.5 w-3.5" />
                          Chuyển ảnh này thành Video
                        </button>
                      </div>
                    </div>
                  )}
                </form>
              )}

              {/* Mode 2 & 3: Text-to-Video & Animate Image to Video */}
              {(studioMode === 'video_text' || studioMode === 'video_animate') && (
                <form onSubmit={handleGenerateVideo} className="space-y-3.5">
                  {studioMode === 'video_animate' && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-slate-700">
                          Ảnh đầu vào để tạo chuyển động video:
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCapture3DSnapshot('animate_video')}
                            className="inline-flex h-8 items-center gap-1 border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 sm:h-7"
                          >
                            <Camera className="h-3 w-3 text-[#0098A1]" />
                            Chụp góc 3D hiện tại
                          </button>
                          <button
                            type="button"
                            onClick={() => animateUploadRef.current?.click()}
                            className="inline-flex h-8 items-center gap-1 border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 sm:h-7"
                          >
                            <Upload className="h-3 w-3" />
                            Tải ảnh công trường
                          </button>
                          <input
                            ref={animateUploadRef}
                            type="file"
                            accept="image/*"
                            onChange={handleUploadForAnimate}
                            className="hidden"
                          />
                        </div>
                      </div>

                      {animateSourceImage ? (
                        <div className="flex items-center gap-3 border border-slate-200 bg-slate-50 p-2">
                          <img
                            src={animateSourceImage}
                            alt="Khung hình đầu video"
                            className="h-16 w-28 border border-slate-200 object-cover"
                          />
                          <span className="text-[11px] text-slate-600">
                            Video sẽ khởi đầu từ chính góc nhìn này và diễn họa chuyển động camera theo mô tả.
                          </span>
                        </div>
                      ) : (
                        <div className="border border-dashed border-slate-300 bg-slate-50 p-3 text-center text-[11px] text-slate-500">
                          Chưa có ảnh nguồn. Nhấn &ldquo;Chụp góc 3D hiện tại&rdquo; hoặc tải ảnh hiện trường từ máy.
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="block font-medium text-slate-700">
                      Kịch bản chuyển động video ({selectedZone.name})
                    </label>
                    <textarea
                      rows={3}
                      value={videoPrompt}
                      onChange={(e) => setVideoPrompt(e.target.value)}
                      className="mt-1 w-full border border-slate-200 p-2.5 text-slate-800 focus:border-[#0098A1] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-600">Khung hình:</span>
                        {(['16:9', '9:16'] as const).map((ar) => (
                          <button
                            key={ar}
                            type="button"
                            onClick={() => setVideoAspect(ar)}
                            className={`border px-2.5 py-1.5 font-mono text-[11px] sm:px-2 sm:py-1 ${
                              videoAspect === ar
                                ? 'border-[#0098A1] bg-[#E6F6F7] font-semibold text-[#006B72]'
                                : 'border-slate-200 bg-white text-slate-600'
                            }`}
                          >
                            {ar}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-600">Thời lượng:</span>
                        {(['6s', '10s'] as const).map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setVideoDuration(d)}
                            className={`border px-2.5 py-1.5 font-mono text-[11px] sm:px-2 sm:py-1 ${
                              videoDuration === d
                                ? 'border-[#0098A1] bg-[#E6F6F7] font-semibold text-[#006B72]'
                                : 'border-slate-200 bg-white text-slate-600'
                            }`}
                          >
                            {d}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={videoBusy || readOnly}
                      className="inline-flex h-10 w-full items-center justify-center gap-1.5 bg-[#0098A1] px-4 font-medium text-white hover:bg-[#007780] disabled:opacity-60 sm:h-8 sm:w-auto"
                    >
                      {videoBusy ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Đang kết xuất Video (có thể mất ~1 phút)...
                        </>
                      ) : (
                        <>
                          <Film className="h-3.5 w-3.5" />
                          {studioMode === 'video_animate' ? 'Diễn họa Video từ Ảnh' : 'Tạo Video từ Văn bản'}
                        </>
                      )}
                    </button>
                  </div>

                  {generatedVideo && (
                    <div className="mt-3 border border-slate-200 bg-slate-50 p-3">
                      <video
                        src={generatedVideo}
                        controls
                        playsInline
                        className="max-h-72 w-full border border-slate-200 bg-black"
                      />
                      <div className="mt-2 flex items-center justify-between text-[11px]">
                        <span className="text-emerald-700">
                          Đã lưu video vào Hồ sơ Thiết kế 3D khu vực {selectedZone.name}.
                        </span>
                        <a
                          href={generatedVideo}
                          download={`${selectedZone.code}_walkthrough.mp4`}
                          className="inline-flex items-center gap-1 font-medium text-[#007780] hover:underline"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Tải về MP4
                        </a>
                      </div>
                    </div>
                  )}
                </form>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Zone Saved 3D Dossier Assets Gallery */}
      {selectedZone && (
        <section className="border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5">
            <h3 className="text-sm font-semibold text-slate-900">
              Thư viện Hồ sơ 3D &amp; Video · {selectedZone.code} ({zoneAssets.length})
            </h3>
            <span className="text-xs text-slate-500">
              Lưu trữ ảnh chụp 3D, phối cảnh AI và video walkthrough
            </span>
          </div>

          {zoneAssets.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Chưa có tài liệu 3D/Video nào được lưu cho {selectedZone.name}. Hãy dùng thanh điều khiển trên mô hình 3D hoặc Studio AI bên trên để tạo hồ sơ cho khu vực này.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
              {zoneAssets.map((asset) => {
                const isVideo = asset.kind === 'video_text' || asset.kind === 'video_animate';
                return (
                  <div key={asset.id} className="flex flex-col border border-slate-200 bg-slate-50/60">
                    <div
                      onClick={() => setPreviewAsset(asset)}
                      className="relative h-36 cursor-pointer overflow-hidden bg-slate-900"
                    >
                      {isVideo ? (
                        <video
                          src={asset.mediaUrl}
                          className="h-full w-full object-cover"
                          muted
                          playsInline
                        />
                      ) : (
                        <img
                          src={asset.mediaUrl}
                          alt={asset.title}
                          className="h-full w-full object-cover"
                        />
                      )}
                      <span className="absolute top-2 left-2 bg-slate-900/85 px-1.5 py-0.5 font-mono text-[10px] text-white">
                        {asset.kind === 'snapshot_3d'
                          ? '3D Twin'
                          : asset.kind === 'ai_render'
                          ? 'AI Render'
                          : 'Video 720p'}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-3 text-xs">
                      <div>
                        <div className="line-clamp-1 font-semibold text-slate-900">{asset.title}</div>
                        <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">{asset.prompt}</p>
                      </div>
                      <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2 text-[11px]">
                        <span className="font-mono text-slate-400">{asset.createdAt}</span>
                        {canEditMaster && !readOnly && (
                          <button
                            type="button"
                            onClick={() => onRemoveDesignAsset(asset.id)}
                            className="text-slate-400 hover:text-red-600"
                            title="Xóa tài liệu"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Asset Preview Modal */}
      {previewAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4"
          onClick={() => setPreviewAsset(null)}
        >
          <div
            className="w-full max-w-4xl border border-slate-200 bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <div className="text-sm font-semibold text-slate-900">{previewAsset.title}</div>
              <button
                type="button"
                onClick={() => setPreviewAsset(null)}
                className="text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Đóng
              </button>
            </div>
            <div className="bg-slate-950 p-4">
              {previewAsset.kind === 'video_text' || previewAsset.kind === 'video_animate' ? (
                <video
                  src={previewAsset.mediaUrl}
                  controls
                  autoPlay
                  playsInline
                  className="mx-auto max-h-[70vh] w-full"
                />
              ) : (
                <img
                  src={previewAsset.mediaUrl}
                  alt={previewAsset.title}
                  className="mx-auto max-h-[70vh] w-auto object-contain"
                />
              )}
            </div>
            <div className="px-5 py-3 text-xs text-slate-600">{previewAsset.prompt}</div>
          </div>
        </div>
      )}
    </div>
  );
};
