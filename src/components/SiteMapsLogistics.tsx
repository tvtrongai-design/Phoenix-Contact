import React, { useState } from 'react';
import {
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Truck,
} from 'lucide-react';
import { PROJECT_INFO } from '../data/pxcProjectData';
import { authFetch } from '../utils/authSession';

interface MapsPlaceResult {
  title: string;
  uri: string;
  reviewSnippets: string[];
}

const LOGISTICS_PRESETS = [
  {
    label: 'Vật tư Điện & Tủ MCB 80A gần KCNC',
    query:
      'Tìm các nhà cung cấp thiết bị điện công nghiệp, dây cáp Cadivi/LS, MCB 80A và vật tư M&E uy tín gần Khu Công Nghệ Cao TP. Thủ Đức (OneHub Saigon).',
  },
  {
    label: 'Kính cường lực, Nhôm hệ & Thạch cao',
    query:
      'Tìm đại lý hoặc xưởng gia công kính cường lực, nhôm hệ vách kính và vật tư trần thạch cao Vĩnh Tường gần Đường D1, KCNC TP. Thủ Đức.',
  },
  {
    label: 'Lộ trình xe tải & Giao nhận OneHub Saigon',
    query:
      'Đường tiếp cận cho xe tải chở vật tư nội thất vào Tòa nhà OneHub Saigon (Lô C1-2, Đường D1, KCNC TP.HCM) từ Xa Lộ Hà Nội và Cao tốc Long Thành - Dầu Giây.',
  },
  {
    label: 'Xưởng gia công Gỗ & Sơn công nghiệp',
    query:
      'Tìm các xưởng gia công gỗ công nghiệp CNC và phụ kiện nội thất văn phòng ở TP. Thủ Đức gần Khu Công Nghệ Cao.',
  },
  {
    label: 'Bệnh viện & Y tế khẩn cấp (HSE)',
    query:
      'Tìm các bệnh viện hoặc phòng khám cấp cứu gần nhất tính từ Tòa nhà OneHub Saigon, KCNC TP.HCM để lập phương án an toàn HSE công trường.',
  },
];

export const SiteMapsLogistics: React.FC = () => {
  const [query, setQuery] = useState(LOGISTICS_PRESETS[0].query);
  const [useDeviceGps, setUseDeviceGps] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string>('Mặc định: OneHub Saigon (10.8551, 106.7985)');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number }>({
    latitude: 10.8551,
    longitude: 106.7985,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    answer: string;
    places: MapsPlaceResult[];
  } | null>(null);

  const handleRequestGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Trình duyệt không hỗ trợ GPS, dùng tọa độ OneHub Saigon.');
      return;
    }
    setGpsStatus('Đang lấy tọa độ thực tế...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        setUseDeviceGps(true);
        setGpsStatus(
          `GPS thiết bị: ${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`
        );
      },
      () => {
        setUseDeviceGps(false);
        setGpsStatus('Không có quyền GPS — giữ tọa độ OneHub Saigon.');
      },
      { timeout: 6000 }
    );
  };

  const runSearch = async (searchText: string) => {
    if (!searchText.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await authFetch('/api/ai/maps-logistics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: searchText,
          latitude: coords.latitude,
          longitude: coords.longitude,
        }),
      });
      const json = (await resp.json()) as {
        answer?: string;
        places?: MapsPlaceResult[];
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(json.error || 'Không truy vấn được dữ liệu Google Maps.');
      }
      setResult({
        answer: json.answer || '',
        places: json.places ?? [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi kết nối tra cứu bản đồ.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(query);
  };

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-white px-3.5 py-3.5 sm:px-5 sm:py-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center bg-[#E6F6F7] text-[#007780]">
            <Truck className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Điều phối Hậu cần &amp; Tra cứu Google Maps — OneHub
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {PROJECT_INFO.site} · Tìm nhanh nhà cung cấp vật tư, tuyến vận chuyển &amp; y tế HSE
            </p>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs sm:w-auto sm:justify-end">
          <span className="font-mono text-[11px] text-slate-500">{gpsStatus}</span>
          <button
            type="button"
            onClick={handleRequestGps}
            className={`inline-flex h-9 items-center gap-1.5 border px-3 text-xs font-medium sm:h-8 sm:px-2.5 ${
              useDeviceGps
                ? 'border-[#0098A1] bg-[#E6F6F7] text-[#006B72]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Navigation className="h-3.5 w-3.5" />
            Cập nhật GPS
          </button>
        </div>
      </div>

      {/* Presets & Search Bar */}
      <div className="space-y-4 border border-slate-200 bg-white p-3.5 sm:p-5">
        <div className="flex flex-wrap gap-2">
          {LOGISTICS_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setQuery(preset.query);
                void runSearch(preset.query);
              }}
              className="min-h-[36px] border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:border-[#0098A1] hover:bg-[#E6F6F7] hover:text-[#006B72] sm:min-h-0"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nhập nhu cầu tìm nhà cung cấp, tuyến đường quanh OneHub..."
              className="h-10 w-full border border-slate-200 bg-white pr-3 pl-9 text-xs text-slate-900 focus:border-[#0098A1] focus:outline-none sm:h-9"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-10 items-center justify-center gap-1.5 bg-[#0098A1] px-4 text-xs font-medium text-white hover:bg-[#007780] disabled:opacity-60 sm:h-9"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Đang tra cứu Maps...
              </>
            ) : (
              <>
                <Compass className="h-3.5 w-3.5" />
                Tra cứu Google Maps
              </>
            )}
          </button>
        </form>

        {error && (
          <div className="border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}
      </div>

      {/* Grounded Response + Mandatory Clickable Google Maps Links */}
      {result && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Narrative Guidance */}
          <div className="border border-slate-200 bg-white p-5 xl:col-span-7">
            <h3 className="border-b border-slate-100 pb-2.5 text-sm font-semibold text-slate-900">
              Tổng hợp Đề xuất Hậu cần &amp; Lộ trình
            </h3>
            <div className="mt-3 space-y-2 text-xs leading-relaxed whitespace-pre-wrap text-slate-700">
              {result.answer}
            </div>
          </div>

          {/* Clickable Grounded Place Cards */}
          <div className="border border-slate-200 bg-white p-5 xl:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Địa điểm thực tế trên Google Maps ({result.places.length})
              </h3>
              <MapPin className="h-4 w-4 text-[#0098A1]" />
            </div>

            {result.places.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                Không có thẻ địa điểm gắn kèm cho truy vấn này. Hãy thử nhấn các nút gợi ý phía trên.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {result.places.map((place, idx) => (
                  <div key={`${place.uri}-${idx}`} className="py-3 first:pt-0 last:pb-0">
                    <a
                      href={place.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-start justify-between gap-2 text-xs font-semibold text-[#007780] hover:underline"
                    >
                      <span>{place.title}</span>
                      <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-[#007780]" />
                    </a>
                    {place.reviewSnippets.length > 0 && (
                      <div className="mt-1.5 space-y-1 border-l-2 border-slate-200 pl-2.5 text-[11px] text-slate-600">
                        {place.reviewSnippets.slice(0, 2).map((snip, sIdx) => (
                          <p key={sIdx} className="line-clamp-2">
                            “{snip}”
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
