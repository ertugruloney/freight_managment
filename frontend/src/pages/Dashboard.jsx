import React, { useEffect, useState, useContext, useMemo } from 'react';
import api from '../api/axios';
import { AuthContext } from '../context/AuthContext';
import { Save, RefreshCw, AlertCircle, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SUPPORTED_CURRENCIES } from '../constants/currencies';

const dashboardSupplierOrder = ['psg', 'dsv', 'link'];
const IC_NAKLIYE_OPTIONS = ['Dahil', 'Dahil Değil'];

const formatPrice = value => value === null || value === undefined
    ? '-'
    : Number(value).toLocaleString('tr-TR', { maximumFractionDigits: 0 });

const formatPercent = value => value === null || !Number.isFinite(value)
    ? '-'
    : `%${Math.abs(value).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`;

const Sparkline = ({ values, color = '#3b82f6' }) => {
    if (values.length < 2) return <span style={{ color: 'var(--text-secondary)' }}>Yetersiz veri</span>;
    const width = 220;
    const height = 56;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    const points = values.map((value, index) => {
        const x = (index / (values.length - 1)) * width;
        const y = height - 5 - ((value - min) / range) * (height - 10);
        return `${x},${y}`;
    }).join(' ');
    return (
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Fiyat trendi" style={{ width: '100%', minWidth: 150, height }}>
            <polyline points={points} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );
};

const sortDashboardSuppliers = (suppliers) => [...suppliers].sort((a, b) => {
    const aIndex = dashboardSupplierOrder.indexOf(String(a.tedarikci_kodu || '').toLowerCase());
    const bIndex = dashboardSupplierOrder.indexOf(String(b.tedarikci_kodu || '').toLowerCase());
    const normalizedA = aIndex === -1 ? dashboardSupplierOrder.length : aIndex;
    const normalizedB = bIndex === -1 ? dashboardSupplierOrder.length : bIndex;
    if (normalizedA !== normalizedB) return normalizedA - normalizedB;
    return String(a.tedarikci_adi || '').localeCompare(String(b.tedarikci_adi || ''), 'tr');
});

const Dashboard = () => {
    const { user } = useContext(AuthContext);
    
    // Core Data States
    const [originalData, setOriginalData] = useState([]);
    const [editableData, setEditableData] = useState([]);
    const [tedarikciler, setTedarikciler] = useState([]);
    const [lines, setLines] = useState([]);
    const [periods, setPeriods] = useState([]);
    const [currencies] = useState(SUPPORTED_CURRENCIES);
    
    // Loading & Error States
    const [loading, setLoading] = useState(true);
    const [saveLoading, setSaveLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState(null);
    const [successMsg, setSuccessMsg] = useState(null);
    
    // Filter States
    const [selectedPeriod, setSelectedPeriod] = useState('Tümü');
    const [selectedCountry, setSelectedCountry] = useState('Tümü');
    const [selectedLine, setSelectedLine] = useState('Tümü');
    const [searchDestination, setSearchDestination] = useState('');
    const [analysisContainer, setAnalysisContainer] = useState('40hc');

    // Fetch initial data
    const fetchData = async ({ silent = false } = {}) => {
        if (!silent) {
            setLoading(true);
            setErrorMsg(null);
        }
        try {
            // Fetch navlun data
            const navlunRes = await api.get('/navlun/');
            if (navlunRes.data.success) {
                setOriginalData(navlunRes.data.data.kayitlar);
                setEditableData(JSON.parse(JSON.stringify(navlunRes.data.data.kayitlar))); // deep copy
                setTedarikciler(sortDashboardSuppliers(navlunRes.data.data.tedarikciler || []));
            }

            // Fetch lookups
            const linesRes = await api.get('/management/line');
            if (linesRes.data.success) setLines(linesRes.data.data.map(l => l.line_adi));

            const periodsRes = await api.get('/management/donem');
            if (periodsRes.data.success) setPeriods(periodsRes.data.data);

        } catch (error) {
            console.error("Veri çekme hatası", error);
            if (!silent) setErrorMsg("Veriler sunucudan çekilirken hata oluştu.");
        } finally {
            if (!silent) setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    useEffect(() => {
        const hasUnsavedChanges = editableData.some((row) => {
            const originalRow = originalData.find((original) => original.id === row.id);
            return originalRow && JSON.stringify(row) !== JSON.stringify(originalRow);
        });
        if (hasUnsavedChanges || saveLoading) return undefined;

        const intervalId = setInterval(() => {
            fetchData({ silent: true });
        }, 10000);
        return () => clearInterval(intervalId);
    }, [editableData, originalData, saveLoading]);

    // Extract unique countries
    const countries = useMemo(() => {
        const list = originalData.map(item => item.ulke).filter(Boolean);
        return ['Tümü', ...new Set(list)].sort();
    }, [originalData]);

    // Extract unique periods for filter dropdown
    const filterPeriods = useMemo(() => {
        const list = periods
            .filter((period) => period.donem)
            .sort((a, b) => {
                const yearDiff = Number(b.yil || 0) - Number(a.yil || 0);
                if (yearDiff !== 0) return yearDiff;
                return Number(b.ay || 0) - Number(a.ay || 0);
            })
            .map((period) => period.donem);
        return ['Tümü', ...new Set(list)];
    }, [periods]);

    useEffect(() => {
        if (filterPeriods.length && !filterPeriods.includes(selectedPeriod)) {
            setSelectedPeriod('Tümü');
        }
    }, [filterPeriods, selectedPeriod]);

    // Period interest details lookup
    const activePeriodInfo = useMemo(() => {
        if (selectedPeriod === 'Tümü') return null;
        const pObj = periods.find(p => p.donem === selectedPeriod);
        if (pObj && pObj.faiz !== null) {
            return {
                rate: parseFloat(pObj.faiz),
                currency: pObj.para_birimi_kodu || ''
            };
        }
        return null;
    }, [selectedPeriod, periods]);

    // Filter Logic
    const filteredData = useMemo(() => {
        return editableData.filter(row => {
            const matchPeriod = selectedPeriod === 'Tümü' || row.donem === selectedPeriod;
            const matchCountry = selectedCountry === 'Tümü' || row.ulke === selectedCountry;
            const matchLine = selectedLine === 'Tümü' || tedarikciler.some(
                supplier => row[`${supplier.tedarikci_kodu}_line_adi`] === selectedLine
            );
            const matchDest = !searchDestination || row.destinasyon.toLowerCase().includes(searchDestination.toLowerCase());
            return matchPeriod && matchCountry && matchLine && matchDest;
        });
    }, [editableData, selectedPeriod, selectedCountry, selectedLine, searchDestination, tedarikciler]);

    // Statistics Calculations
    const statistics = useMemo(() => {
        const stats = {
            totalCount: filteredData.length,
            uniqueCountries: new Set(filteredData.map(r => r.ulke).filter(Boolean)).size,
            averages: {}
        };

        tedarikciler.forEach(t => {
            const calculateAverage = field => {
                const validPrices = filteredData
                    .map(row => parseFloat(row[`${t.tedarikci_kodu}_${field}`]))
                    .filter(price => !isNaN(price) && price > 0);
                return validPrices.length
                    ? Math.round(validPrices.reduce((sum, price) => sum + price, 0) / validPrices.length)
                    : null;
            };
            stats.averages[t.tedarikci_adi] = {
                fiyat20: calculateAverage('20dc'),
                fiyat40: calculateAverage('40hc'),
            };
        });

        return stats;
    }, [filteredData, tedarikciler]);

    // Interest calculation: Principal = Price / (1 + (rate/100) * (vade/365))
    const calculatePrincipal = (price, interestRate, vadeDays = 30) => {
        if (!price || isNaN(price) || price <= 0) return null;
        if (!interestRate || isNaN(interestRate) || interestRate < 0) return price;
        const factor = 1 + (interestRate / 100) * (vadeDays / 365);
        return price / factor;
    };

    // Decision Logic helper (returns supplier name with lowest price)
    const findCheapestSupplier = (row, fieldType) => {
        let lowestPrice = Infinity;
        let cheapestSupplier = '';

        tedarikciler.forEach(t => {
            const price = parseFloat(row[`${t.tedarikci_kodu}_${fieldType}`]);
            if (price && !isNaN(price) && price > 0 && price < lowestPrice) {
                lowestPrice = price;
                cheapestSupplier = t.tedarikci_adi;
            }
        });

        return cheapestSupplier || '-';
    };

    // Calculate decision table dynamically
    const decisionTableData = useMemo(() => {
        return filteredData.map(row => {
            const cheapest20 = findCheapestSupplier(row, '20dc');
            const cheapest40 = findCheapestSupplier(row, '40hc');

            // Find principal prices
            let principal20 = null;
            let principal40 = null;
            let icNakliye20 = '';
            let icNakliye40 = '';

            const pObj = periods.find(p => p.donem === row.donem);
            const interestRate = pObj ? parseFloat(pObj.faiz) : null;
            const isInterestTL = pObj && ((pObj.para_birimi_kodu || '').toUpperCase() === 'TRY' || (pObj?.para_birimi_kodu || '').toUpperCase() === 'TL');

            if (cheapest20 !== '-') {
                const tObj = tedarikciler.find(t => t.tedarikci_adi === cheapest20);
                const price = parseFloat(row[`${tObj.tedarikci_kodu}_20dc`]);
                const currency = row[`${tObj.tedarikci_kodu}_para_birimi`] || '';
                icNakliye20 = row[`${tObj.tedarikci_kodu}_ic_nakliye_dahil`] || '';
                const isSupplierTL = tObj && tObj.tl_ile_odeme === 1;
                const isCurrencyTL = currency.toUpperCase() === 'TRY' || currency.toUpperCase() === 'TL';

                if (isSupplierTL && isCurrencyTL && interestRate !== null && isInterestTL) {
                    principal20 = calculatePrincipal(price, interestRate);
                } else {
                    principal20 = price;
                }
            }

            if (cheapest40 !== '-') {
                const tObj = tedarikciler.find(t => t.tedarikci_adi === cheapest40);
                const price = parseFloat(row[`${tObj.tedarikci_kodu}_40hc`]);
                const currency = row[`${tObj.tedarikci_kodu}_para_birimi`] || '';
                icNakliye40 = row[`${tObj.tedarikci_kodu}_ic_nakliye_dahil`] || '';
                const isSupplierTL = tObj && tObj.tl_ile_odeme === 1;
                const isCurrencyTL = currency.toUpperCase() === 'TRY' || currency.toUpperCase() === 'TL';

                if (isSupplierTL && isCurrencyTL && interestRate !== null && isInterestTL) {
                    principal40 = calculatePrincipal(price, interestRate);
                } else {
                    principal40 = price;
                }
            }

            // Get decision line (from the cheapest 20dc if available, else 40hc)
            let decisionLine = '';
            const mainCheapest = cheapest20 !== '-' ? cheapest20 : cheapest40;
            if (mainCheapest !== '-') {
                const tObj = tedarikciler.find(t => t.tedarikci_adi === mainCheapest);
                decisionLine = row[`${tObj.tedarikci_kodu}_line_adi`] || '';
            }

            return {
                id: row.id,
                destinasyon: row.destinasyon,
                ulke: row.ulke,
                donem: row.donem,
                line: decisionLine,
                karar20: cheapest20,
                icNakliye20,
                principal20: principal20,
                karar40: cheapest40,
                icNakliye40,
                principal40: principal40,
                ozel_not: row.ozel_not || ''
            };
        });
    }, [filteredData, tedarikciler, periods]);

    // Handle inline updates
    const handleCellChange = (id, field, value) => {
        setEditableData(prev => prev.map(row => {
            if (row.id === id) {
                return { ...row, [field]: value };
            }
            return row;
        }));
    };

    // Save changes to backend
    const handleSaveChanges = async () => {
        setSaveLoading(true);
        setErrorMsg(null);
        setSuccessMsg(null);

        // Find modified rows
        const modifiedRows = [];
        editableData.forEach(row => {
            const originalRow = originalData.find(orig => orig.id === row.id);
            if (originalRow) {
                const updates = {};
                let isModified = false;

                Object.keys(row).forEach(key => {
                    if (row[key] !== originalRow[key]) {
                        updates[key] = row[key];
                        isModified = true;
                    }
                });

                if (isModified) {
                    modifiedRows.push({
                        id: row.id,
                        donem: row.donem,
                        updates: updates
                    });
                }
            }
        });

        if (modifiedRows.length === 0) {
            setSuccessMsg("Değişiklik tespit edilmedi.");
            setSaveLoading(false);
            return;
        }

        try {
            const response = await api.put('/navlun/update', { rows: modifiedRows });
            if (response.data.success) {
                setSuccessMsg("Değişiklikler başarıyla veritabanına kaydedildi!");
                await fetchData({ silent: true });
            } else {
                setErrorMsg(response.data.message || "Kaydetme hatası oluştu.");
            }
        } catch (error) {
            console.error("Kaydetme hatası", error);
            setErrorMsg("Sunucu güncellenirken bir hata oluştu.");
        } finally {
            setSaveLoading(false);
        }
    };

    const handleDeleteOffer = async (row, supplier) => {
        const confirmed = window.confirm(
            `${row.destinasyon} / ${row.donem} için ${supplier.tedarikci_adi} teklifini silmek istediğinize emin misiniz?`
        );
        if (!confirmed) return;

        setSaveLoading(true);
        setErrorMsg(null);
        setSuccessMsg(null);
        try {
            const response = await api.delete('/navlun/delete', {
                data: { id: row.id, tedarikci_kodu: supplier.tedarikci_kodu }
            });
            if (response.data.success) {
                setSuccessMsg('Teklif başarıyla silindi.');
                await fetchData({ silent: true });
            } else {
                setErrorMsg(response.data.message || 'Teklif silinemedi.');
            }
        } catch (error) {
            console.error('Teklif silme hatası', error);
            setErrorMsg(error.response?.data?.message || 'Teklif silinirken bir hata oluştu.');
        } finally {
            setSaveLoading(false);
        }
    };

    const handleDeleteRecord = async (row) => {
        const confirmed = window.confirm(
            `${row.destinasyon} / ${row.ulke} / ${row.donem} genel kaydını ve tüm tedarikçi tekliflerini silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`
        );
        if (!confirmed) return;

        setSaveLoading(true);
        setErrorMsg(null);
        setSuccessMsg(null);
        try {
            const response = await api.delete('/navlun/delete-record', { data: { id: row.id } });
            if (response.data.success) {
                setSuccessMsg('Genel kayıt ve bağlı teklifler başarıyla silindi.');
                await fetchData({ silent: true });
            } else {
                setErrorMsg(response.data.message || 'Genel kayıt silinemedi.');
            }
        } catch (error) {
            console.error('Genel kayıt silme hatası', error);
            setErrorMsg(error.response?.data?.message || 'Genel kayıt silinirken bir hata oluştu.');
        } finally {
            setSaveLoading(false);
        }
    };

    // Supplier styling colors
    const supplierColors = [
        { bg: 'rgba(16, 185, 129, 0.08)', border: 'rgba(16, 185, 129, 0.2)' },  // PSG - Green tint
        { bg: 'rgba(59, 130, 246, 0.08)', border: 'rgba(59, 130, 246, 0.2)' },   // DSV - Blue tint
        { bg: 'rgba(168, 85, 247, 0.08)', border: 'rgba(168, 85, 247, 0.2)' }   // LINK - Purple tint
    ];
    const editableTableHeaderStyle = { fontWeight: 700 };

    const average = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    const validPrice = value => {
        const parsed = parseFloat(value);
        return !isNaN(parsed) && parsed > 0 ? parsed : null;
    };

    const supplierAnalytics = useMemo(() => tedarikciler.map(supplier => {
        const prices20 = filteredData.map(row => validPrice(row[`${supplier.tedarikci_kodu}_20dc`])).filter(value => value !== null);
        const prices40 = filteredData.map(row => validPrice(row[`${supplier.tedarikci_kodu}_40hc`])).filter(value => value !== null);
        return {
            code: supplier.tedarikci_kodu,
            name: supplier.tedarikci_adi,
            offerCount: new Set(filteredData.filter(row => validPrice(row[`${supplier.tedarikci_kodu}_20dc`]) || validPrice(row[`${supplier.tedarikci_kodu}_40hc`])).map(row => row.id)).size,
            avg20: average(prices20),
            min20: prices20.length ? Math.min(...prices20) : null,
            max20: prices20.length ? Math.max(...prices20) : null,
            avg40: average(prices40),
            min40: prices40.length ? Math.min(...prices40) : null,
            max40: prices40.length ? Math.max(...prices40) : null,
            wins20: filteredData.filter(row => findCheapestSupplier(row, '20dc') === supplier.tedarikci_adi).length,
            wins40: filteredData.filter(row => findCheapestSupplier(row, '40hc') === supplier.tedarikci_adi).length,
        };
    }), [filteredData, tedarikciler]);

    const countryAnalytics = useMemo(() => {
        const groups = {};
        filteredData.forEach(row => {
            if (!row.ulke) return;
            if (!groups[row.ulke]) groups[row.ulke] = { rows: new Set(), prices20: [], prices40: [] };
            groups[row.ulke].rows.add(row.id);
            tedarikciler.forEach(supplier => {
                const price20 = validPrice(row[`${supplier.tedarikci_kodu}_20dc`]);
                const price40 = validPrice(row[`${supplier.tedarikci_kodu}_40hc`]);
                if (price20 !== null) groups[row.ulke].prices20.push(price20);
                if (price40 !== null) groups[row.ulke].prices40.push(price40);
            });
        });
        return Object.entries(groups).map(([country, group]) => ({
            country,
            destinationCount: group.rows.size,
            avg20: average(group.prices20),
            lowest20: group.prices20.length ? Math.min(...group.prices20) : null,
            avg40: average(group.prices40),
            lowest40: group.prices40.length ? Math.min(...group.prices40) : null,
        })).sort((a, b) => (b.avg20 || 0) - (a.avg20 || 0));
    }, [filteredData, tedarikciler]);

    const periodAnalytics = useMemo(() => {
        const groups = {};
        filteredData.forEach(row => {
            if (!row.donem) return;
            if (!groups[row.donem]) groups[row.donem] = { prices20: [], prices40: [] };
            tedarikciler.forEach(supplier => {
                const price20 = validPrice(row[`${supplier.tedarikci_kodu}_20dc`]);
                const price40 = validPrice(row[`${supplier.tedarikci_kodu}_40hc`]);
                if (price20 !== null) groups[row.donem].prices20.push(price20);
                if (price40 !== null) groups[row.donem].prices40.push(price40);
            });
        });
        return Object.entries(groups).map(([period, group]) => ({
            period,
            avg20: average(group.prices20),
            avg40: average(group.prices40),
        })).sort((a, b) => a.period.localeCompare(b.period));
    }, [filteredData, tedarikciler]);

    const advancedAnalytics = useMemo(() => {
        const periodLookup = new Map(periods.map(period => [period.donem, Number(period.yil || 0) * 12 + Number(period.ay || 0)]));
        const periodKey = period => periodLookup.get(period) ?? 0;
        const scopedRows = editableData.filter(row => {
            const matchCountry = selectedCountry === 'Tümü' || row.ulke === selectedCountry;
            const matchLine = selectedLine === 'Tümü' || tedarikciler.some(supplier => row[`${supplier.tedarikci_kodu}_line_adi`] === selectedLine);
            const matchDestination = !searchDestination || String(row.destinasyon || '').toLocaleLowerCase('tr').includes(searchDestination.toLocaleLowerCase('tr'));
            return matchCountry && matchLine && matchDestination;
        });
        const availablePeriods = [...new Set(scopedRows.map(row => row.donem).filter(Boolean))]
            .sort((a, b) => periodKey(a) - periodKey(b))
            .slice(-12);
        const allowedPeriods = new Set(availablePeriods);
        const rows = scopedRows.filter(row => allowedPeriods.has(row.donem));
        const latestPeriod = availablePeriods.at(-1) || null;
        const previousPeriod = availablePeriods.at(-2) || null;

        const rowMarketPrice = row => {
            const prices = tedarikciler
                .map(supplier => validPrice(row[`${supplier.tedarikci_kodu}_${analysisContainer}`]))
                .filter(value => value !== null);
            return average(prices);
        };
        const destinationSeries = {};
        rows.forEach(row => {
            const price = rowMarketPrice(row);
            if (price === null || !row.destinasyon) return;
            if (!destinationSeries[row.destinasyon]) destinationSeries[row.destinasyon] = {};
            if (!destinationSeries[row.destinasyon][row.donem]) destinationSeries[row.destinasyon][row.donem] = [];
            destinationSeries[row.destinasyon][row.donem].push(price);
        });

        const series = Object.entries(destinationSeries).map(([destination, byPeriod]) => {
            const points = availablePeriods
                .filter(period => byPeriod[period]?.length)
                .map(period => ({ period, value: average(byPeriod[period]) }));
            const values = points.map(point => point.value);
            const first = values[0] ?? null;
            const last = values.at(-1) ?? null;
            const trendPercent = first && last ? ((last - first) / first) * 100 : null;
            const mean = average(values);
            const deviation = mean && values.length > 1
                ? Math.sqrt(values.reduce((sum, value) => sum + ((value - mean) ** 2), 0) / values.length) / mean * 100
                : null;
            return { destination, points, values, trendPercent, volatility: deviation };
        });

        const monthlyChanges = series.map(item => {
            const current = item.points.find(point => point.period === latestPeriod)?.value ?? null;
            const previous = item.points.find(point => point.period === previousPeriod)?.value ?? null;
            return {
                destination: item.destination,
                current,
                previous,
                change: current && previous ? ((current - previous) / previous) * 100 : null,
            };
        }).filter(item => item.change !== null).sort((a, b) => Math.abs(b.change) - Math.abs(a.change));

        const supplierPair = tedarikciler.slice(0, 2);
        const supplierComparison = [];
        if (supplierPair.length === 2) {
            series.forEach(item => {
                const destinationRows = rows.filter(row => row.destinasyon === item.destination);
                const pairA = destinationRows.map(row => validPrice(row[`${supplierPair[0].tedarikci_kodu}_${analysisContainer}`])).filter(value => value !== null);
                const pairB = destinationRows.map(row => validPrice(row[`${supplierPair[1].tedarikci_kodu}_${analysisContainer}`])).filter(value => value !== null);
                const priceA = average(pairA);
                const priceB = average(pairB);
                if (priceA === null || priceB === null) return;
                supplierComparison.push({ destination: item.destination, priceA, priceB, winner: priceA <= priceB ? supplierPair[0].tedarikci_adi : supplierPair[1].tedarikci_adi });
            });
        }
        const wins = supplierPair.map(supplier => supplierComparison.filter(item => item.winner === supplier.tedarikci_adi).length);

        const priceChecks = series.map(item => {
            const current = item.points.find(point => point.period === latestPeriod)?.value ?? null;
            const priorValues = item.points.filter(point => point.period !== latestPeriod).map(point => point.value);
            const avg12 = average(priorValues);
            const avg3 = average(item.points.slice(-4, -1).map(point => point.value));
            const difference = current && avg12 ? ((current - avg12) / avg12) * 100 : null;
            return { destination: item.destination, current, avg12, avg3, difference };
        }).filter(item => item.difference !== null).sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference));

        return {
            availablePeriods,
            latestPeriod,
            previousPeriod,
            monthlyChanges,
            trends: series.filter(item => item.trendPercent !== null).sort((a, b) => Math.abs(b.trendPercent) - Math.abs(a.trendPercent)),
            volatility: series.filter(item => item.volatility !== null).sort((a, b) => b.volatility - a.volatility).slice(0, 10),
            supplierPair,
            supplierComparison,
            wins,
            priceChecks,
        };
    }, [editableData, periods, tedarikciler, selectedCountry, selectedLine, searchDestination, analysisContainer]);

    if (loading) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh', flexDirection: 'column', gap: '1rem' }}>
                <RefreshCw className="animate-spin" size={40} style={{ color: 'var(--accent-color)' }} />
                <p style={{ color: 'var(--text-secondary)' }}>Veriler yükleniyor, lütfen bekleyin...</p>
            </div>
        );
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            
            {/* Topbar Welcome / Info */}
            <div className="glass" style={{ padding: '1.25rem 2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        🚢 Denizyolu Navlun Fiyatları
                    </h1>
                  
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: 500, fontSize: '0.9rem' }}>👋 Hoş geldiniz, <strong>{user?.tedarikci_adi || 'Kullanıcı'}</strong></div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Sistem Yöneticisi (Admin)</div>
                    </div>
                    {user?.is_admin && (
                        <Link to="/add" className="btn btn-primary" style={{ padding: '0.6rem 1.2rem', gap: '0.4rem' }}>
                            <Plus size={16} /> Yeni Kayıt Ekle
                        </Link>
                    )}
                </div>
            </div>

            {/* Notification Messages */}
            {successMsg && (
                <div className="glass" style={{ padding: '1rem 1.5rem', borderColor: 'var(--success-color)', color: 'var(--success-color)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <AlertCircle size={20} style={{ color: 'var(--success-color)' }} />
                    <span>{successMsg}</span>
                </div>
            )}
            {errorMsg && (
                <div className="glass" style={{ padding: '1rem 1.5rem', borderColor: 'var(--danger-color)', color: 'var(--danger-color)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <AlertCircle size={20} style={{ color: 'var(--danger-color)' }} />
                    <span>{errorMsg}</span>
                </div>
            )}

            {/* Filter Sidebar & Layout Grid */}
            <div className="dashboard-grid">
                
                {/* Left Filter Widget Panel */}
                <div className="glass" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    <h3 style={{ fontSize: '1.1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        🔍 Filtreler
                    </h3>
                    
                    {/* Period selection */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Tarih (Dönem) Seçin</label>
                        <select 
                            className="input-field" 
                            value={selectedPeriod} 
                            onChange={(e) => setSelectedPeriod(e.target.value)}
                        >
                            {filterPeriods.map(p => (
                                <option key={p} value={p}>{p}</option>
                            ))}
                        </select>
                    </div>

                    {/* Interest Rate Metric display */}
                    {activePeriodInfo && (
                        <div style={{ background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.2)', borderRadius: '8px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                📊 Dönem Faizi
                            </span>
                            <div style={{ fontSize: '1.5rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                %{activePeriodInfo.rate.toFixed(2)}
                                <span style={{ fontSize: '0.9rem', fontWeight: 400, color: 'var(--text-secondary)', marginLeft: '0.25rem' }}>
                                    ({activePeriodInfo.currency})
                                </span>
                            </div>
                        </div>
                    )}

                    {/* Country selection */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Ülke Seçin</label>
                        <select 
                            className="input-field" 
                            value={selectedCountry} 
                            onChange={(e) => setSelectedCountry(e.target.value)}
                        >
                            {countries.map(c => (
                                <option key={c} value={c}>{c}</option>
                            ))}
                        </select>
                    </div>

                    {/* Destination Search */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Line Seçin</label>
                        <select
                            className="input-field"
                            value={selectedLine}
                            onChange={(e) => setSelectedLine(e.target.value)}
                        >
                            <option value="Tümü">Tümü</option>
                            {lines.map(line => (
                                <option key={line} value={line}>{line}</option>
                            ))}
                        </select>
                    </div>

                    {/* Destination Search */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Destinasyon Ara</label>
                        <input 
                            type="text" 
                            className="input-field" 
                            placeholder="Örn: Istanbul, Izmir" 
                            value={searchDestination}
                            onChange={(e) => setSearchDestination(e.target.value)}
                        />
                    </div>
                </div>

                {/* Right Metrics & Main Content Area */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                    
                    {/* Metrics Dashboard */}
                    <div className="metrics-grid">
                        <div className="glass" style={{ padding: '1.25rem' }}>
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Toplam Kayıt</div>
                            <div style={{ fontSize: '1.875rem', fontWeight: 600, marginTop: '0.25rem' }}>{statistics.totalCount}</div>
                        </div>
                        
                        <div className="glass" style={{ padding: '1.25rem' }}>
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Benzersiz Ülke</div>
                            <div style={{ fontSize: '1.875rem', fontWeight: 600, marginTop: '0.25rem' }}>{statistics.uniqueCountries}</div>
                        </div>

                        {tedarikciler.map(t => (
                            <div className="glass" key={t.tedarikci_kodu} style={{ padding: '1.25rem' }}>
                                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Ortalama {t.tedarikci_adi} 20''DC</div>
                                <div style={{ fontSize: '1.875rem', fontWeight: 600, marginTop: '0.25rem' }}>
                                    {statistics.averages[t.tedarikci_adi]?.fiyat20 ? `$${statistics.averages[t.tedarikci_adi].fiyat20.toLocaleString()}` : '-'}
                                </div>
                                <div style={{ borderTop: '1px solid var(--border-color)', marginTop: '0.8rem', paddingTop: '0.8rem' }}>
                                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Ortalama {t.tedarikci_adi} 40''HC</div>
                                    <div style={{ fontSize: '1.5rem', fontWeight: 600, marginTop: '0.25rem' }}>
                                        {statistics.averages[t.tedarikci_adi]?.fiyat40 ? `$${statistics.averages[t.tedarikci_adi].fiyat40.toLocaleString()}` : '-'}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Editable Data Table Grid */}
                    <div className="glass" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                                <h3 style={{ fontSize: '1.2rem', fontWeight: 600 }}>📋 Navlun Fiyat Listesi (Düzenlenebilir)</h3>
                                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                                    💡 Sütunlardaki açılır menü ve sayısal hücreleri tıklayarak doğrudan düzenleyebilirsiniz.
                                </p>
                            </div>
                            <button 
                                onClick={handleSaveChanges} 
                                disabled={saveLoading}
                                className="btn btn-primary" 
                                style={{ gap: '0.5rem', alignSelf: 'flex-start', padding: '0.6rem 1.2rem' }}
                            >
                                <Save size={16} />
                                {saveLoading ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
                            </button>
                        </div>

                        <div className="table-container" style={{ maxHeight: '600px', overflowY: 'auto', width: '100%' }}>
                            <table style={{ borderCollapse: 'separate', borderSpacing: 0, width: '100%' }}>
                                <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                                    <tr>
	                                        <th style={{ ...editableTableHeaderStyle, minWidth: '60px' }}>ID</th>
	                                        <th style={{ ...editableTableHeaderStyle, minWidth: '150px' }}>Destinasyon</th>
	                                        <th style={{ ...editableTableHeaderStyle, minWidth: '100px' }}>Ülke</th>
	                                        <th style={{ ...editableTableHeaderStyle, minWidth: '100px' }}>Dönem</th>
                                        
                                        {/* Dynamic Supplier Headings */}
                                        {tedarikciler.map((t, idx) => {
                                            const colors = supplierColors[idx % supplierColors.length];
                                            return (
                                                <React.Fragment key={t.tedarikci_kodu}>
	                                                    <th style={{ ...editableTableHeaderStyle, background: colors.bg, borderLeft: `1px solid ${colors.border}`, minWidth: '130px' }}>{t.tedarikci_adi} Line</th>
	                                                    <th style={{ ...editableTableHeaderStyle, background: colors.bg, minWidth: '100px' }}>{t.tedarikci_adi} Aktarma</th>
	                                                    <th style={{ ...editableTableHeaderStyle, background: colors.bg, minWidth: '100px' }}>{t.tedarikci_adi} Transit</th>
	                                                    <th style={{ ...editableTableHeaderStyle, background: colors.bg, minWidth: '100px' }}>{t.tedarikci_adi} 20''DC</th>
	                                                    <th style={{ ...editableTableHeaderStyle, background: colors.bg, minWidth: '100px' }}>{t.tedarikci_adi} 40''HC</th>
	                                                    <th style={{ ...editableTableHeaderStyle, background: colors.bg, minWidth: '90px' }}>{t.tedarikci_adi} FT</th>
	                                                    <th style={{ ...editableTableHeaderStyle, background: colors.bg, minWidth: '110px' }}>{t.tedarikci_adi} PB</th>
	                                                    <th style={{ ...editableTableHeaderStyle, background: colors.bg, minWidth: '130px' }}>{t.tedarikci_adi} İç Nakliye</th>
	                                                    <th style={{ ...editableTableHeaderStyle, background: colors.bg, minWidth: '90px' }}>{t.tedarikci_adi} İşlem</th>
                                                </React.Fragment>
                                            );
                                        })}
                                        
	                                        <th style={{ ...editableTableHeaderStyle, minWidth: '200px' }}>Özel Not</th>
                                            {user?.is_admin && <th style={{ ...editableTableHeaderStyle, minWidth: '100px' }}>Genel Kayıt</th>}
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredData.map(row => (
                                        <tr key={row.id}>
                                            <td style={{ fontWeight: '500', color: 'var(--text-secondary)' }}>{row.id}</td>
                                            <td style={{ fontWeight: '500' }}>{row.destinasyon}</td>
                                            <td>{row.ulke}</td>
                                            <td>{row.donem}</td>

                                            {/* Dynamic Supplier Cell values */}
                                            {tedarikciler.map((t, idx) => {
                                                const colors = supplierColors[idx % supplierColors.length];
                                                
                                                const lineVal = row[`${t.tedarikci_kodu}_line_adi`] || '';
                                                const aktarmaVal = row[`${t.tedarikci_kodu}_aktarma_limani`] || '';
                                                const transitVal = row[`${t.tedarikci_kodu}_transit_sure`] || '';
                                                const dc20Val = row[`${t.tedarikci_kodu}_20dc`] || '';
                                                const hc40Val = row[`${t.tedarikci_kodu}_40hc`] || '';
                                                const ftVal = row[`${t.tedarikci_kodu}_free_time`] || '';
                                                const pbVal = row[`${t.tedarikci_kodu}_para_birimi`] || '';
                                                const icNakliyeVal = row[`${t.tedarikci_kodu}_ic_nakliye_dahil`] || '';

                                                return (
                                                    <React.Fragment key={t.tedarikci_kodu}>
                                                        {/* Line selection drop-down */}
                                                        <td style={{ background: colors.bg, borderLeft: `1px solid ${colors.border}` }}>
                                                            <select 
                                                                value={lineVal} 
                                                                onChange={(e) => handleCellChange(row.id, `${t.tedarikci_kodu}_line_adi`, e.target.value)}
                                                                style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', cursor: 'pointer' }}
                                                            >
                                                                <option value="" style={{background: 'var(--surface-color)'}}>-</option>
                                                                {lines.map(line => (
                                                                    <option key={line} value={line} style={{background: 'var(--surface-color)'}}>{line}</option>
                                                                ))}
                                                            </select>
                                                        </td>
                                                        {/* Aktarma selection */}
                                                        <td style={{ background: colors.bg }}>
                                                            <select
                                                                value={aktarmaVal}
                                                                onChange={(e) => handleCellChange(row.id, `${t.tedarikci_kodu}_aktarma_limani`, e.target.value)}
                                                                style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', cursor: 'pointer' }}
                                                            >
                                                                <option value="" style={{ background: 'var(--surface-color)' }}>-</option>
                                                                <option value="Direkt" style={{ background: 'var(--surface-color)' }}>Direkt</option>
                                                                <option value="Aktarmalı" style={{ background: 'var(--surface-color)' }}>Aktarmalı</option>
                                                            </select>
                                                        </td>
                                                        {/* Transit time text input */}
                                                        <td style={{ background: colors.bg }}>
                                                            <input
                                                                type="text"
                                                                value={transitVal}
                                                                onChange={(e) => handleCellChange(row.id, `${t.tedarikci_kodu}_transit_sure`, e.target.value)}
                                                                style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', textAlign: 'center' }}
                                                                placeholder="-"
                                                            />
                                                        </td>
                                                        {/* 20DC number input */}
                                                        <td style={{ background: colors.bg }}>
                                                            <input 
                                                                type="number" 
                                                                value={dc20Val} 
                                                                onChange={(e) => handleCellChange(row.id, `${t.tedarikci_kodu}_20dc`, e.target.value === '' ? null : parseFloat(e.target.value))}
                                                                style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', textAlign: 'right' }}
                                                                placeholder="-"
                                                            />
                                                        </td>
                                                        {/* 40HC number input */}
                                                        <td style={{ background: colors.bg }}>
                                                            <input 
                                                                type="number" 
                                                                value={hc40Val} 
                                                                onChange={(e) => handleCellChange(row.id, `${t.tedarikci_kodu}_40hc`, e.target.value === '' ? null : parseFloat(e.target.value))}
                                                                style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', textAlign: 'right' }}
                                                                placeholder="-"
                                                            />
                                                        </td>
                                                        {/* Free Time text input */}
                                                        <td style={{ background: colors.bg }}>
                                                            <input 
                                                                type="text" 
                                                                value={ftVal} 
                                                                onChange={(e) => handleCellChange(row.id, `${t.tedarikci_kodu}_free_time`, e.target.value === '' ? null : e.target.value)}
                                                                style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', textAlign: 'center' }}
                                                                placeholder="Örn: 14 gün veya 7+3"
                                                            />
                                                        </td>
                                                        {/* Currency selection drop-down */}
                                                        <td style={{ background: colors.bg }}>
                                                            <select 
                                                                value={pbVal} 
                                                                onChange={(e) => handleCellChange(row.id, `${t.tedarikci_kodu}_para_birimi`, e.target.value)}
                                                                style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', cursor: 'pointer' }}
                                                            >
                                                                <option value="" style={{background: 'var(--surface-color)'}}>-</option>
                                                                {currencies.map(curr => (
                                                                    <option key={curr} value={curr} style={{background: 'var(--surface-color)'}}>{curr}</option>
                                                                ))}
                                                            </select>
                                                        </td>
                                                        {/* Inland transport selection */}
                                                        <td style={{ background: colors.bg }}>
                                                            <select
                                                                value={icNakliyeVal}
                                                                onChange={(e) => handleCellChange(row.id, `${t.tedarikci_kodu}_ic_nakliye_dahil`, e.target.value)}
                                                                style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', cursor: 'pointer' }}
                                                            >
                                                                <option value="" style={{ background: 'var(--surface-color)' }}>-</option>
                                                                {IC_NAKLIYE_OPTIONS.map(option => (
                                                                    <option key={option} value={option} style={{ background: 'var(--surface-color)' }}>{option}</option>
                                                                ))}
                                                            </select>
                                                        </td>
                                                        <td style={{ background: colors.bg, textAlign: 'center' }}>
                                                            <button
                                                                type="button"
                                                                className="btn"
                                                                onClick={() => handleDeleteOffer(row, t)}
                                                                disabled={saveLoading}
                                                                title={`${t.tedarikci_adi} teklifini sil`}
                                                                aria-label={`${t.tedarikci_adi} teklifini sil`}
                                                                style={{ padding: '0.45rem', color: 'var(--danger-color)' }}
                                                            >
                                                                <Trash2 size={16} />
                                                            </button>
                                                        </td>
                                                    </React.Fragment>
                                                );
                                            })}

                                            {/* Özel Not cell */}
                                            <td>
                                                <input 
                                                    type="text" 
                                                    value={row.ozel_not || ''} 
                                                    onChange={(e) => handleCellChange(row.id, 'ozel_not', e.target.value)}
                                                    style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none' }}
                                                    placeholder="..."
                                                />
                                            </td>
                                            {user?.is_admin && (
                                                <td style={{ textAlign: 'center' }}>
                                                    <button
                                                        type="button"
                                                        className="btn btn-danger"
                                                        onClick={() => handleDeleteRecord(row)}
                                                        disabled={saveLoading}
                                                        title="Genel kaydı ve tüm teklifleri sil"
                                                        aria-label="Genel kaydı ve tüm teklifleri sil"
                                                        style={{ padding: '0.45rem' }}
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Decision Table (Karar Tablosu) */}
                    <div className="glass" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        <div>
                            <h3 style={{ fontSize: '1.2rem', fontWeight: 600 }}>📊 Karar Tablosu</h3>
                            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                                En düşük fiyatı teklif eden tedarikçiler ve TL ödeme vade/faizsiz ana para hesaplamaları.
                            </p>
                        </div>

                        <div className="table-container" style={{ width: '100%' }}>
                            <table style={{ width: '100%' }}>
                                <thead>
                                    <tr>
                                        <th>Destinasyon</th>
                                        <th>Ülke</th>
                                        <th>Dönem</th>
                                        <th>Line</th>
                                        <th>Karar (20''DC)</th>
                                        <th>İç Nakliye (20''DC)</th>
                                        <th>Faizsiz Ana Para (20''DC)</th>
                                        <th>Karar (40''HC)</th>
                                        <th>İç Nakliye (40''HC)</th>
                                        <th>Faizsiz Ana Para (40''HC)</th>
                                        <th>Özel Not</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {decisionTableData.map(row => (
                                        <tr key={row.id}>
                                            <td style={{ fontWeight: '500' }}>{row.destinasyon}</td>
                                            <td>{row.ulke}</td>
                                            <td>{row.donem}</td>
                                            <td style={{ color: 'var(--accent-color)', fontWeight: '500' }}>{row.line || '-'}</td>
                                            
                                            {/* 20DC Decision */}
                                            <td style={{ fontWeight: '600' }}>
                                                {row.karar20}
                                            </td>
                                            <td>{row.icNakliye20 || '-'}</td>
                                            <td style={{ textAlign: 'right', fontWeight: '500' }}>
                                                {row.principal20 !== null ? `$${row.principal20.toFixed(2)}` : '-'}
                                            </td>
                                            
                                            {/* 40HC Decision */}
                                            <td style={{ fontWeight: '600' }}>
                                                {row.karar40}
                                            </td>
                                            <td>{row.icNakliye40 || '-'}</td>
                                            <td style={{ textAlign: 'right', fontWeight: '500' }}>
                                                {row.principal40 !== null ? `$${row.principal40.toFixed(2)}` : '-'}
                                            </td>

                                            {/* Special note input (propagate modifications back to editable data) */}
                                            <td>
                                                <input 
                                                    type="text" 
                                                    value={row.ozel_not} 
                                                    onChange={(e) => handleCellChange(row.id, 'ozel_not', e.target.value)}
                                                    style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none' }}
                                                    placeholder="..."
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Advanced historical analytics */}
                    <div className="glass" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'end', flexWrap: 'wrap' }}>
                            <div>
                                <h3 style={{ fontSize: '1.2rem' }}>🧠 Gelişmiş Fiyat Analizleri</h3>
                                <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '0.25rem' }}>
                                    Mevcut filtreler kapsamında son 12 dönemin piyasa ortalamaları kullanılır.
                                </p>
                            </div>
                            <label style={{ minWidth: 180, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                Konteyner tipi
                                <select className="input-field" value={analysisContainer} onChange={event => setAnalysisContainer(event.target.value)} style={{ marginTop: '0.35rem' }}>
                                    <option value="20dc">20' DC</option>
                                    <option value="40hc">40' HC</option>
                                </select>
                            </label>
                        </div>

                        {!advancedAnalytics.availablePeriods.length ? (
                            <div style={{ color: 'var(--text-secondary)', padding: '1rem 0' }}>Analiz üretmek için dönemsel fiyat verisi bulunamadı.</div>
                        ) : (
                            <>
                                <div className="charts-grid">
                                    <section style={{ background: 'var(--surface-color)', borderRadius: 10, padding: '1rem' }}>
                                        <h4>📊 Aylık Fiyat Değişimi</h4>
                                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', margin: '0.25rem 0 0.8rem' }}>
                                            {advancedAnalytics.previousPeriod || '-'} → {advancedAnalytics.latestPeriod || '-'}
                                        </p>
                                        {advancedAnalytics.monthlyChanges.length ? advancedAnalytics.monthlyChanges.slice(0, 8).map(item => (
                                            <div key={item.destination} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '1rem', padding: '0.45rem 0', borderBottom: '1px solid var(--border-color)' }}>
                                                <span>{item.destination}</span>
                                                <strong style={{ color: item.change > 0 ? 'var(--danger-color)' : 'var(--success-color)' }}>
                                                    {item.change > 0 ? '↑' : '↓'} {formatPercent(item.change)}
                                                </strong>
                                            </div>
                                        )) : <span style={{ color: 'var(--text-secondary)' }}>Karşılaştırılabilir iki dönem bulunamadı.</span>}
                                    </section>

                                    <section style={{ background: 'var(--surface-color)', borderRadius: 10, padding: '1rem' }}>
                                        <h4>📈 12 Aylık Trend</h4>
                                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', margin: '0.25rem 0 0.8rem' }}>En belirgin yükseliş ve düşüş eğilimleri</p>
                                        {advancedAnalytics.trends.slice(0, 4).map((item, index) => (
                                            <div key={item.destination} style={{ display: 'grid', gridTemplateColumns: 'minmax(100px, 1fr) 1.4fr auto', alignItems: 'center', gap: '0.75rem', borderBottom: '1px solid var(--border-color)' }}>
                                                <div><strong>{item.destination}</strong><div style={{ color: 'var(--text-secondary)', fontSize: '0.7rem' }}>{item.values.length} dönem</div></div>
                                                <Sparkline values={item.values} color={supplierColors[index % supplierColors.length].border.replace('0.2', '1')} />
                                                <strong style={{ color: item.trendPercent > 0 ? 'var(--danger-color)' : 'var(--success-color)' }}>
                                                    {item.trendPercent > 0 ? '↑' : '↓'} {formatPercent(item.trendPercent)}
                                                </strong>
                                            </div>
                                        ))}
                                        {!advancedAnalytics.trends.length && <span style={{ color: 'var(--text-secondary)' }}>Trend için en az iki dönem gerekli.</span>}
                                    </section>
                                </div>

                                <section>
                                    <h4 style={{ marginBottom: '0.75rem' }}>⚖️ İki Nakliyeci Karşılaştırması</h4>
                                    {advancedAnalytics.supplierPair.length === 2 ? (
                                        <>
                                            <div className="table-container">
                                                <table>
                                                    <thead><tr><th>Destinasyon</th><th>{advancedAnalytics.supplierPair[0].tedarikci_adi}</th><th>{advancedAnalytics.supplierPair[1].tedarikci_adi}</th><th>Avantajlı</th></tr></thead>
                                                    <tbody>{advancedAnalytics.supplierComparison.slice(0, 10).map(item => (
                                                        <tr key={item.destination}><td>{item.destination}</td><td>{formatPrice(item.priceA)}</td><td>{formatPrice(item.priceB)}</td><td style={{ color: 'var(--success-color)', fontWeight: 600 }}>{item.winner}</td></tr>
                                                    ))}</tbody>
                                                </table>
                                            </div>
                                            <p style={{ marginTop: '0.75rem', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                                                {advancedAnalytics.supplierPair[0].tedarikci_adi}: {advancedAnalytics.wins[0]} destinasyonda; {advancedAnalytics.supplierPair[1].tedarikci_adi}: {advancedAnalytics.wins[1]} destinasyonda daha avantajlı.
                                            </p>
                                        </>
                                    ) : <span style={{ color: 'var(--text-secondary)' }}>Karşılaştırma için en az iki nakliyeci gerekli.</span>}
                                </section>

                                <div className="charts-grid">
                                    <section style={{ background: 'var(--surface-color)', borderRadius: 10, padding: '1rem' }}>
                                        <h4>💡 Bu Fiyat Gerçekten İyi mi?</h4>
                                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', margin: '0.25rem 0 0.8rem' }}>Güncel dönem fiyatının geçmiş ortalamayla karşılaştırması</p>
                                        {advancedAnalytics.priceChecks.slice(0, 6).map(item => (
                                            <div key={item.destination} style={{ padding: '0.65rem 0', borderBottom: '1px solid var(--border-color)' }}>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}><strong>{item.destination}</strong><strong style={{ color: item.difference > 0 ? 'var(--danger-color)' : 'var(--success-color)' }}>{item.difference > 0 ? '+' : '-'}{formatPercent(item.difference)}</strong></div>
                                                <div style={{ color: 'var(--text-secondary)', fontSize: '0.72rem', marginTop: '0.25rem' }}>12 ay: {formatPrice(item.avg12)} · Son 3 ay: {formatPrice(item.avg3)} · Güncel: {formatPrice(item.current)}</div>
                                                <div style={{ fontSize: '0.75rem', marginTop: '0.2rem' }}>{item.difference > 5 ? 'Piyasa geçmişine göre yüksek.' : item.difference < -5 ? 'Piyasa geçmişine göre avantajlı.' : 'Geçmiş ortalamaya yakın.'}</div>
                                            </div>
                                        ))}
                                        {!advancedAnalytics.priceChecks.length && <span style={{ color: 'var(--text-secondary)' }}>Geçmiş karşılaştırması için yeterli veri yok.</span>}
                                    </section>

                                    <section style={{ background: 'var(--surface-color)', borderRadius: 10, padding: '1rem' }}>
                                        <h4>〽️ En Çok Değişen Destinasyonlar</h4>
                                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', margin: '0.25rem 0 0.8rem' }}>Son 12 dönemde standart sapma / ortalama oranı</p>
                                        {advancedAnalytics.volatility.map((item, index) => (
                                            <div key={item.destination} style={{ display: 'grid', gridTemplateColumns: '24px 1fr auto', gap: '0.6rem', padding: '0.45rem 0', alignItems: 'center', borderBottom: '1px solid var(--border-color)' }}>
                                                <span style={{ color: 'var(--text-secondary)' }}>{index + 1}.</span><span>{item.destination}</span><strong>{formatPercent(item.volatility)}</strong>
                                            </div>
                                        ))}
                                        {!advancedAnalytics.volatility.length && <span style={{ color: 'var(--text-secondary)' }}>Volatilite için yeterli veri yok.</span>}
                                    </section>
                                </div>
                            </>
                        )}
                    </div>

                    {/* Analytics Section */}
                    <div className="glass" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                        <div>
                            <h3 style={{ fontSize: '1.2rem', fontWeight: 600 }}>📈 Ayrıntılı Analizler</h3>
                            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                                Seçili filtrelere göre tedarikçi, ülke ve dönem bazlı teklif performansı.
                            </p>
                        </div>

                        <div>
                            <h4 style={{ marginBottom: '0.75rem' }}>Tedarikçi Performans Tablosu</h4>
                            <div className="table-container">
                                <table style={{ width: '100%' }}>
                                    <thead><tr><th>Tedarikçi</th><th>Teklif</th><th>Ort. 20DC</th><th>Min / Maks 20DC</th><th>20DC Kazanım</th><th>Ort. 40HC</th><th>Min / Maks 40HC</th><th>40HC Kazanım</th></tr></thead>
                                    <tbody>{supplierAnalytics.map(item => (
                                        <tr key={item.code}>
                                            <td style={{ fontWeight: 600 }}>{item.name}</td><td>{item.offerCount}</td>
                                            <td>{item.avg20 !== null ? `$${Math.round(item.avg20).toLocaleString()}` : '-'}</td>
                                            <td>{item.min20 !== null ? `$${Math.round(item.min20).toLocaleString()} / $${Math.round(item.max20).toLocaleString()}` : '-'}</td>
                                            <td>{item.wins20}</td>
                                            <td>{item.avg40 !== null ? `$${Math.round(item.avg40).toLocaleString()}` : '-'}</td>
                                            <td>{item.min40 !== null ? `$${Math.round(item.min40).toLocaleString()} / $${Math.round(item.max40).toLocaleString()}` : '-'}</td>
                                            <td>{item.wins40}</td>
                                        </tr>
                                    ))}</tbody>
                                </table>
                            </div>
                        </div>

                        <div className="charts-grid">
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                                <h4>Ortalama Teklif Karşılaştırması</h4>
                                {supplierAnalytics.map((item, index) => {
                                    const maxValue = Math.max(...supplierAnalytics.flatMap(value => [value.avg20 || 0, value.avg40 || 0]), 1);
                                    return <div key={item.code} style={{ display: 'grid', gridTemplateColumns: '90px 1fr 70px', gap: '0.6rem', alignItems: 'center' }}>
                                        <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{item.name}</span>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                            <div style={{ width: `${((item.avg20 || 0) / maxValue) * 100}%`, minWidth: item.avg20 ? '3px' : 0, height: '10px', borderRadius: '4px', background: supplierColors[index % supplierColors.length].border }} />
                                            <div style={{ width: `${((item.avg40 || 0) / maxValue) * 100}%`, minWidth: item.avg40 ? '3px' : 0, height: '10px', borderRadius: '4px', background: 'var(--accent-color)' }} />
                                        </div>
                                        <span style={{ fontSize: '0.7rem', textAlign: 'right' }}>20 / 40</span>
                                    </div>;
                                })}
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                                <h4>Dönemsel Ortalama Fiyatlar</h4>
                                {periodAnalytics.length ? periodAnalytics.map(item => {
                                    const maxValue = Math.max(...periodAnalytics.flatMap(value => [value.avg20 || 0, value.avg40 || 0]), 1);
                                    return <div key={item.period} style={{ display: 'grid', gridTemplateColumns: '85px 1fr 100px', gap: '0.6rem', alignItems: 'center' }}>
                                        <span style={{ fontSize: '0.75rem' }}>{item.period}</span>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                            <div style={{ width: `${((item.avg20 || 0) / maxValue) * 100}%`, height: '9px', background: '#3b82f6', borderRadius: '4px' }} />
                                            <div style={{ width: `${((item.avg40 || 0) / maxValue) * 100}%`, height: '9px', background: '#a855f7', borderRadius: '4px' }} />
                                        </div>
                                        <span style={{ fontSize: '0.7rem', textAlign: 'right' }}>${Math.round(item.avg20 || 0)} / ${Math.round(item.avg40 || 0)}</span>
                                    </div>;
                                }) : <span style={{ color: 'var(--text-secondary)' }}>Veri bulunamadı.</span>}
                            </div>
                        </div>

                        <div>
                            <h4 style={{ marginBottom: '0.75rem' }}>Ülke Bazlı Fiyat Analizi</h4>
                            <div className="table-container">
                                <table style={{ width: '100%' }}>
                                    <thead><tr><th>Ülke</th><th>Destinasyon</th><th>Ort. 20DC</th><th>En Düşük 20DC</th><th>Ort. 40HC</th><th>En Düşük 40HC</th></tr></thead>
                                    <tbody>{countryAnalytics.map(item => (
                                        <tr key={item.country}><td style={{ fontWeight: 600 }}>{item.country}</td><td>{item.destinationCount}</td>
                                            <td>{item.avg20 !== null ? `$${Math.round(item.avg20).toLocaleString()}` : '-'}</td><td>{item.lowest20 !== null ? `$${Math.round(item.lowest20).toLocaleString()}` : '-'}</td>
                                            <td>{item.avg40 !== null ? `$${Math.round(item.avg40).toLocaleString()}` : '-'}</td><td>{item.lowest40 !== null ? `$${Math.round(item.lowest40).toLocaleString()}` : '-'}</td>
                                        </tr>
                                    ))}</tbody>
                                </table>
                            </div>
                        </div>
                    </div>

                </div>

            </div>

        </div>
    );
};

export default Dashboard;
