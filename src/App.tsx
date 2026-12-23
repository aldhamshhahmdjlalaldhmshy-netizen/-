import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Barcode,
  BellRing,
  ClipboardList,
  Cloud,
  CloudOff,
  Database,
  DatabaseBackup,
  Eye,
  FileDown,
  FileUp,
  Fingerprint,
  KeyRound,
  LogOut,
  RefreshCw,
  ScanBarcode,
  Search,
  Share2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { AddProductModal } from './components/AddProductModal';
import { AdminAuthModal, AdminAuthModalMode } from './components/AdminAuthModal';
import { AdminWebSearchPanel } from './components/AdminWebSearchPanel';
import { BackupRestoreModal } from './components/BackupRestoreModal';
import { BarcodePrintModal } from './components/BarcodePrintModal';
import { BarcodeScannerModal } from './components/BarcodeScannerModal';
import { DatabaseConnectionModal } from './components/DatabaseConnectionModal';
import { FavoritesModal } from './components/FavoritesModal';
import { FingerprintAttendanceModal } from './components/FingerprintAttendanceModal';
import { HeroSection } from './components/HeroSection';
import { Navbar } from './components/Navbar';
import { OrderInquiryModal } from './components/OrderInquiryModal';
import { PdfImportModal } from './components/PdfImportModal';
import { PharmacyLocationSection } from './components/PharmacyLocationSection';
import { ProductDetailsModal } from './components/ProductDetailsModal';
import { AdminStatusTab, ProductShowcase } from './components/ProductShowcase';
import { ProductsPdfExportModal } from './components/ProductsPdfExportModal';
import { ProformaInvoiceModal } from './components/ProformaInvoiceModal';
import { PurchaseOrderModal } from './components/PurchaseOrderModal';
import { ShareAppModal } from './components/ShareAppModal';
import { StockAlertModal } from './components/StockAlertModal';
import { SubAccountsModal } from './components/SubAccountsModal';
import {
  AdminFingerprintConfig,
  DEFAULT_PRODUCTS,
  FULL_ADMIN_PERMISSIONS,
  OWNER_AUTH_SESSION,
  buildSaleOrderItemFromProduct,
  createDefaultCompletedOrders,
  loadAdminFingerprint,
  loadAdminPin,
  loadAuthSessionDetail,
  loadCompletedOrders,
  loadEyePrints,
  loadFavoriteIds,
  loadOrderCart,
  loadPharmacyLocation,
  loadProducts,
  loadPurchaseOrders,
  loadStockAlertSettings,
  loadSubAccounts,
  saveAdminFingerprint,
  saveAdminPin,
  saveAuthSessionDetail,
  saveCompletedOrders,
  saveEyePrints,
  saveFavoriteIds,
  saveOrderCart,
  savePharmacyLocation,
  saveProducts,
  savePurchaseOrders,
  saveStockAlertSettings,
  saveSubAccounts,
} from './data/pharmacyDefaults';
import {
  ActiveAuthSession,
  CompletedSaleOrder,
  EyePrintProfile,
  OrderCartItem,
  PharmacistAccount,
  PharmacistPermissions,
  PharmacyLocation,
  PharmacyProduct,
  PurchaseOrder,
  ScheduledAlertRunLog,
  StockAlertSettings,
} from './types/pharmacy';
import { exportProductsToCsv } from './utils/csvExport';
import {
  PharmacyDatabaseBackup,
  exportFullDatabaseBackupJson,
} from './utils/databaseBackup';
import { buildPurchaseOrdersForLowStock } from './utils/purchaseOrderUtils';
import {
  LowStockItemSummary,
  appendScheduledAlertLog,
  clearScheduledAlertLogs,
  dispatchEmailStockAlert,
  dispatchScheduledStockSummary,
  findDueScheduledSlotKey,
  formatTimeArabic12h,
  getExpiredProducts,
  getLowStockProducts,
  loadScheduledAlertLogs,
  triggerBrowserStockNotification,
} from './utils/stockAlerts';
import {
  OWNER_ADMIN_EMAIL,
  auth,
  consumeGoogleRedirectResult,
  signInAdminWithGoogle,
  signInAdminWithGoogleRedirect,
  signOutFirebaseAdmin,
} from './firebase';
import { buildChromeLaunchHref, copyTextToClipboard } from './utils/shareLink';
import {
  checkIsCloudAdmin,
  deleteCompletedOrderFromFirestore,
  deleteEyePrintFromFirestore,
  deleteProductFromFirestore,
  loadAdminPrivateData,
  saveAdminSecurityToFirestore,
  saveLocationToFirestore,
  saveStockAlertsToFirestore,
  subscribePublicCatalog,
  subscribePublicLocation,
  syncCompletedOrdersBatchToFirestore,
  syncFullStateToFirestore,
  syncPurchaseOrdersToFirestore,
  syncSubAccountsToFirestore,
  upsertCompletedOrderToFirestore,
  upsertEyePrintToFirestore,
  upsertProductToFirestore,
  upsertProductsBatchToFirestore,
} from './services/pharmacyFirestore';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error';
  actionLabel?: string;
  actionHref?: string;
}

export default function App() {
  const [products, setProducts] = useState<PharmacyProduct[]>(() => loadProducts());
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteIds());
  const [orderCart, setOrderCart] = useState<OrderCartItem[]>(() => loadOrderCart());
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(() => loadPurchaseOrders());
  const [completedOrders, setCompletedOrders] = useState<CompletedSaleOrder[]>(() =>
    loadCompletedOrders()
  );
  const [activeAdminTab, setActiveAdminTab] = useState<AdminStatusTab>('all');
  const [alertSettings, setAlertSettings] = useState<StockAlertSettings>(() =>
    loadStockAlertSettings()
  );
  const [scheduledLogs, setScheduledLogs] = useState<ScheduledAlertRunLog[]>(() =>
    loadScheduledAlertLogs()
  );
  const processingScheduledSlotRef = useRef<string | null>(null);
  const [location, setLocation] = useState<PharmacyLocation>(() => loadPharmacyLocation());
  const [subAccounts, setSubAccounts] = useState<PharmacistAccount[]>(() => loadSubAccounts());
  const [eyePrints, setEyePrints] = useState<EyePrintProfile[]>(() => loadEyePrints());
  const [authSession, setAuthSession] = useState<ActiveAuthSession | null>(() =>
    loadAuthSessionDetail()
  );
  const [isCustomerPreview, setIsCustomerPreview] = useState(false);
  const [adminPin, setAdminPin] = useState<string>(() => loadAdminPin());
  const [fingerprintConfig, setFingerprintConfig] = useState<AdminFingerprintConfig>(() =>
    loadAdminFingerprint()
  );

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isPdfImportOpen, setIsPdfImportOpen] = useState(false);
  const [isFavoritesOpen, setIsFavoritesOpen] = useState(false);
  const [isProformaOpen, setIsProformaOpen] = useState(false);
  const [isBarcodePrintOpen, setIsBarcodePrintOpen] = useState(false);
  const [isBarcodeScannerOpen, setIsBarcodeScannerOpen] = useState(false);
  const [isStockAlertModalOpen, setIsStockAlertModalOpen] = useState(false);
  const [isPurchaseOrderOpen, setIsPurchaseOrderOpen] = useState(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isPdfExportOpen, setIsPdfExportOpen] = useState(false);
  const [isSubAccountsModalOpen, setIsSubAccountsModalOpen] = useState(false);
  const [isAttendanceSystemOpen, setIsAttendanceSystemOpen] = useState(false);
  const [isDbModalOpen, setIsDbModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [shareTargetProduct, setShareTargetProduct] = useState<PharmacyProduct | null>(null);
  const [pdfExportFilteredSnapshot, setPdfExportFilteredSnapshot] = useState<PharmacyProduct[] | null>(null);
  const [barcodeTargetProducts, setBarcodeTargetProducts] = useState<PharmacyProduct[] | null>(null);
  const [pendingNewProductBarcode, setPendingNewProductBarcode] = useState('');
  const [editingProduct, setEditingProduct] = useState<PharmacyProduct | null>(null);
  const [detailsProduct, setDetailsProduct] = useState<PharmacyProduct | null>(null);
  const [inquiryProduct, setInquiryProduct] = useState<PharmacyProduct | null>(null);
  const [authModalMode, setAuthModalMode] = useState<AdminAuthModalMode | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isCloudAdmin, setIsCloudAdmin] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudAuthErrorHelp, setCloudAuthErrorHelp] = useState<{
    message: string;
    openChromeHref?: string;
    canTryRedirect?: boolean;
    canCopyLink?: boolean;
  } | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const productsRef = useRef(products);
  productsRef.current = products;
  const locationRef = useRef(location);
  locationRef.current = location;
  const alertSettingsRef = useRef(alertSettings);
  alertSettingsRef.current = alertSettings;
  const adminPinRef = useRef(adminPin);
  adminPinRef.current = adminPin;
  const fingerprintConfigRef = useRef(fingerprintConfig);
  fingerprintConfigRef.current = fingerprintConfig;
  const subAccountsRef = useRef(subAccounts);
  subAccountsRef.current = subAccounts;
  const eyePrintsRef = useRef(eyePrints);
  eyePrintsRef.current = eyePrints;
  const purchaseOrdersRef = useRef(purchaseOrders);
  purchaseOrdersRef.current = purchaseOrders;
  const completedOrdersRef = useRef(completedOrders);
  completedOrdersRef.current = completedOrders;
  const isCloudAdminRef = useRef(isCloudAdmin);
  isCloudAdminRef.current = isCloudAdmin;
  const hasCloudProductsRef = useRef(false);
  const privateProductMapRef = useRef<Map<string, { purchasePrice?: number; supplierEmail?: string }>>(
    new Map()
  );
  const resolvedSharedProductParamRef = useRef(false);

  const mergePrivateDetails = useCallback((items: PharmacyProduct[]): PharmacyProduct[] => {
    const map = privateProductMapRef.current;
    if (map.size === 0) return items;
    return items.map((item) => {
      const priv = map.get(item.id);
      if (!priv) return item;
      return {
        ...item,
        ...(priv.purchasePrice !== undefined ? { purchasePrice: priv.purchasePrice } : {}),
        ...(priv.supplierEmail !== undefined ? { supplierEmail: priv.supplierEmail } : {}),
      };
    });
  }, []);

  useEffect(() => {
    const unsubCatalog = subscribePublicCatalog((cloudProducts, fromCloud) => {
      if (fromCloud) {
        hasCloudProductsRef.current = true;
        const merged = mergePrivateDetails(cloudProducts);
        setProducts(merged);
        saveProducts(merged);

        if (!resolvedSharedProductParamRef.current) {
          try {
            const params = new URLSearchParams(window.location.search);
            const sharedProductId = params.get('product');
            if (sharedProductId) {
              const matched = merged.find((item) => item.id === sharedProductId);
              if (matched) {
                resolvedSharedProductParamRef.current = true;
                setDetailsProduct(matched);
              }
            }
          } catch {
            // Ignore URL query parsing errors
          }
        }
      } else if (hasCloudProductsRef.current) {
        setProducts([]);
        saveProducts([]);
      }
    });

    const unsubLocation = subscribePublicLocation((cloudLocation) => {
      if (cloudLocation) {
        setLocation(cloudLocation);
        savePharmacyLocation(cloudLocation);
      }
    });

    return () => {
      unsubCatalog();
      unsubLocation();
    };
  }, [mergePrivateDetails]);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (!user) {
        setIsCloudAdmin(false);
        privateProductMapRef.current = new Map();
        return;
      }

      void checkIsCloudAdmin(user).then(async (adminOk) => {
        setIsCloudAdmin(adminOk);
        if (!adminOk) {
          privateProductMapRef.current = new Map();
          return;
        }

        setCloudSyncing(true);
        try {
          const cloudAdminData = await loadAdminPrivateData();
          if (cloudAdminData.offline) {
            setToast({
              id: Date.now(),
              message:
                'الاتصال بالسحابة بطيء أو متقطع حاليًا — يتم عرض البيانات المحفوظة محليًا حتى تستقر الشبكة.',
              tone: 'error',
            });
            return;
          }
          privateProductMapRef.current = cloudAdminData.privateProductMap;

          if (cloudAdminData.privateProductMap.size > 0) {
            setProducts((prev) => {
              const merged = mergePrivateDetails(prev);
              saveProducts(merged);
              return merged;
            });
          }

          if (!cloudAdminData.catalogInitialized) {
            await syncFullStateToFirestore({
              products: productsRef.current,
              location: locationRef.current,
              stockAlerts: alertSettingsRef.current,
              adminPin: adminPinRef.current,
              fingerprintConfig: fingerprintConfigRef.current,
              subAccounts: subAccountsRef.current,
              eyePrints: eyePrintsRef.current,
              purchaseOrders: purchaseOrdersRef.current,
              completedOrders: completedOrdersRef.current,
              replaceExistingCatalog: false,
            });
            hasCloudProductsRef.current = productsRef.current.length > 0;
            setToast({
              id: Date.now(),
              message:
                'تم ربط السحابة وحفظ بياناتك الحالية تلقائيًا — تظهر الآن لجميع من يفتح التطبيق.',
              tone: 'success',
            });
          } else {
            if (cloudAdminData.subAccounts) {
              setSubAccounts(cloudAdminData.subAccounts);
              saveSubAccounts(cloudAdminData.subAccounts);
            }
            if (cloudAdminData.eyePrints) {
              setEyePrints(cloudAdminData.eyePrints);
              saveEyePrints(cloudAdminData.eyePrints);
            }
            if (cloudAdminData.purchaseOrders) {
              setPurchaseOrders(cloudAdminData.purchaseOrders);
              savePurchaseOrders(cloudAdminData.purchaseOrders);
            }
            if (cloudAdminData.completedOrders) {
              setCompletedOrders(cloudAdminData.completedOrders);
              saveCompletedOrders(cloudAdminData.completedOrders);
            }
            if (cloudAdminData.stockAlerts) {
              setAlertSettings(cloudAdminData.stockAlerts);
              saveStockAlertSettings(cloudAdminData.stockAlerts);
            }
            if (cloudAdminData.adminPin) {
              setAdminPin(cloudAdminData.adminPin);
              saveAdminPin(cloudAdminData.adminPin);
            }
            if (cloudAdminData.fingerprintConfig) {
              setFingerprintConfig(cloudAdminData.fingerprintConfig);
              saveAdminFingerprint(cloudAdminData.fingerprintConfig);
            }
          }
        } catch (err) {
          console.error('Cloud admin sync error:', err);
          setToast({
            id: Date.now(),
            message: 'تعذر إكمال المزامنة السحابية مع قاعدة البيانات. يرجى المحاولة مجددًا.',
            tone: 'error',
          });
        } finally {
          setCloudSyncing(false);
        }
      });
    });

    return () => unsubAuth();
  }, [mergePrivateDetails]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const sharedProductId = params.get('product');
      if (sharedProductId) {
        const matched = products.find((item) => item.id === sharedProductId);
        if (matched) {
          resolvedSharedProductParamRef.current = true;
          setDetailsProduct(matched);
        }
      }
    } catch {
      // Ignore URL query parsing errors
    }
    // Run once on initial load to resolve shared ?product= links
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isAdmin = authSession !== null;
  const canManage = isAdmin && !isCustomerPreview;

  const activePermissions: PharmacistPermissions = useMemo(() => {
    if (!authSession) {
      return {
        manageProducts: false,
        managePricing: false,
        exportData: false,
        importPdf: false,
        manageInventoryAlerts: false,
        manageLocation: false,
        manageSubAccounts: false,
      };
    }
    if (authSession.role === 'owner') {
      return FULL_ADMIN_PERMISSIONS;
    }
    const liveAccount = subAccounts.find((acc) => acc.id === authSession.accountId);
    return liveAccount ? liveAccount.permissions : authSession.permissions;
  }, [authSession, subAccounts]);

  const favoriteProducts = useMemo(() => {
    const idSet = new Set(favoriteIds);
    return products.filter((item) => idSet.has(item.id));
  }, [products, favoriteIds]);

  const lowStockItems = useMemo(
    () => getLowStockProducts(products, alertSettings.defaultMinThreshold),
    [products, alertSettings.defaultMinThreshold]
  );

  const draftPoCount = useMemo(
    () => purchaseOrders.filter((po) => po.status === 'draft').length,
    [purchaseOrders]
  );

  const activeClockedInCount = useMemo(() => {
    const ownerOpen = (fingerprintConfig.attendanceLog || []).some(
      (entry) => typeof entry.checkOutAt !== 'number'
    )
      ? 1
      : 0;
    const staffOpen = subAccounts.filter((acc) =>
      (acc.attendanceLog || []).some((entry) => typeof entry.checkOutAt !== 'number')
    ).length;
    return ownerOpen + staffOpen;
  }, [fingerprintConfig.attendanceLog, subAccounts]);

  const showToast = useCallback(
    (
      message: string,
      tone: 'success' | 'error' = 'success',
      action?: { label: string; href: string }
    ) => {
      setToast({
        id: Date.now(),
        message,
        tone,
        actionLabel: action?.label,
        actionHref: action?.href,
      });
    },
    []
  );

  const handleStartRedirectSignIn = useCallback(async () => {
    setCloudAuthErrorHelp(null);
    const currentChromeHref =
      typeof window !== 'undefined' ? buildChromeLaunchHref(window.location.href) : undefined;
    try {
      try {
        sessionStorage.setItem('pharmacy_pending_redirect_ts', String(Date.now()));
        localStorage.setItem('pharmacy_pending_redirect_ts', String(Date.now()));
      } catch {
        // Ignore storage errors
      }
      await signInAdminWithGoogleRedirect();
    } catch (err) {
      try {
        sessionStorage.removeItem('pharmacy_pending_redirect_ts');
        localStorage.removeItem('pharmacy_pending_redirect_ts');
      } catch {
        // Ignore storage errors
      }
      const code = (err as { code?: string } | null)?.code || '';
      const msg = `تعذر بدء التحويل المباشر لتسجيل الدخول (${code || 'error'}). اضغط القائمة (⋮) بالأعلى واختر «الفتح في متصفح Chrome» ثم جرّب المزامنة.`;
      setCloudAuthErrorHelp({
        message: msg,
        openChromeHref: currentChromeHref,
        canTryRedirect: false,
        canCopyLink: true,
      });
      showToast(msg, 'error');
    }
  }, [showToast]);

  useEffect(() => {
    let pendingTs = 0;
    try {
      const sTs = Number(sessionStorage.getItem('pharmacy_pending_redirect_ts') || '0');
      const lTs = Number(localStorage.getItem('pharmacy_pending_redirect_ts') || '0');
      pendingTs = Math.max(sTs, lTs);
      sessionStorage.removeItem('pharmacy_pending_redirect_ts');
      localStorage.removeItem('pharmacy_pending_redirect_ts');
    } catch {
      pendingTs = 0;
    }
    const wasPendingRedirect = pendingTs > 0 && Date.now() - pendingTs < 5 * 60 * 1000;
    const currentChromeHref =
      typeof window !== 'undefined' ? buildChromeLaunchHref(window.location.href) : undefined;

    let cancelled = false;
    void consumeGoogleRedirectResult()
      .then(async (redirectUser) => {
        if (cancelled) return;
        if (!redirectUser) {
          if (wasPendingRedirect) {
            window.setTimeout(() => {
              if (cancelled || auth.currentUser) return;
              try {
                sessionStorage.setItem('pharmacy_auto_redirect_blocked', '1');
              } catch {
                // Ignore storage errors
              }
              const msg =
                'لم يحتفظ هذا المتصفح الداخلي بجلسة جوجل بعد التحويل. اضغط القائمة (⋮) بالأعلى واختر «الفتح في متصفح Chrome» أو انسخ الرابط وافتحه في تطبيق كروم.';
              setCloudAuthErrorHelp({
                message: msg,
                openChromeHref: currentChromeHref,
                canTryRedirect: true,
                canCopyLink: true,
              });
              showToast(msg, 'error');
            }, 900);
          }
          return;
        }
        const adminOk = await checkIsCloudAdmin(redirectUser);
        if (!adminOk) {
          await signOutFirebaseAdmin();
          showToast(
            `الحساب (${redirectUser.email || ''}) غير مصرح له بالنشر السحابي. استخدم حساب المدير: ${OWNER_ADMIN_EMAIL}`,
            'error'
          );
          return;
        }
        try {
          sessionStorage.removeItem('pharmacy_auto_redirect_blocked');
        } catch {
          // Ignore storage errors
        }
        setCloudAuthErrorHelp(null);
        setFirebaseUser(redirectUser);
        setIsCloudAdmin(true);
      })
      .catch((err) => {
        if (cancelled) return;
        const code = (err as { code?: string } | null)?.code || '';
        const msg = `تعذر إكمال تسجيل الدخول بالتحويل المباشر (${code || 'auth-error'}). اضغط القائمة (⋮) بالأعلى واختر «الفتح في متصفح Chrome».`;
        setCloudAuthErrorHelp({
          message: msg,
          openChromeHref: currentChromeHref,
          canTryRedirect: true,
          canCopyLink: true,
        });
        showToast(msg, 'error');
      });

    return () => {
      cancelled = true;
    };
  }, [showToast]);

  const handleGoogleAdminSignIn = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
    openChromeHref?: string;
  }> => {
    setCloudAuthErrorHelp(null);
    const isInsideIframe =
      typeof window !== 'undefined' &&
      (() => {
        try {
          return window.self !== window.top;
        } catch {
          return true;
        }
      })();
    const currentChromeHref =
      typeof window !== 'undefined' ? buildChromeLaunchHref(window.location.href) : undefined;
    const startedAt = Date.now();

    try {
      const user = await signInAdminWithGoogle();
      const adminOk = await checkIsCloudAdmin(user);
      if (!adminOk) {
        await signOutFirebaseAdmin();
        const msg = `الحساب (${user.email || ''}) غير مصرح له بالنشر السحابي. يرجى الدخول بحساب المدير: ${OWNER_ADMIN_EMAIL}`;
        setCloudAuthErrorHelp({ message: msg });
        return { ok: false, error: msg };
      }
      setCloudAuthErrorHelp(null);
      setFirebaseUser(user);
      setIsCloudAdmin(true);
      return { ok: true };
    } catch (err) {
      const elapsedMs = Date.now() - startedAt;
      const code = (err as { code?: string } | null)?.code || '';
      const raw = err instanceof Error ? err.message : String(err);
      const isPopupBlockedOrClosed =
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        raw.includes('popup-blocked') ||
        raw.includes('popup-closed-by-user') ||
        raw.includes('cancelled-popup-request');

      let autoRedirectBlocked = false;
      let lastAttempt = 0;
      try {
        autoRedirectBlocked = sessionStorage.getItem('pharmacy_auto_redirect_blocked') === '1';
        lastAttempt = Number(sessionStorage.getItem('pharmacy_redirect_auth_ts') || '0');
      } catch {
        autoRedirectBlocked = false;
        lastAttempt = 0;
      }

      const shouldAutoRedirect =
        !isInsideIframe &&
        !autoRedirectBlocked &&
        Date.now() - lastAttempt > 60_000 &&
        (code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment' ||
          ((code === 'auth/popup-closed-by-user' || raw.includes('popup-closed-by-user')) &&
            elapsedMs < 12_000));

      if (shouldAutoRedirect) {
        try {
          sessionStorage.setItem('pharmacy_redirect_auth_ts', String(Date.now()));
          sessionStorage.setItem('pharmacy_pending_redirect_ts', String(Date.now()));
          localStorage.setItem('pharmacy_pending_redirect_ts', String(Date.now()));
          await signInAdminWithGoogleRedirect();
          return { ok: true };
        } catch {
          // Fall through to helpful error banner
        }
      }

      let message = `تعذر تسجيل الدخول بحساب جوجل حاليًا (${code || 'error'}). اضغط القائمة (⋮) بالأعلى واختر «الفتح في متصفح Chrome» ثم جرّب المزامنة.`;
      if (isInsideIframe && isPopupBlockedOrClosed) {
        message =
          'تم إيقاف نافذة تسجيل الدخول داخل إطار جوجل استوديو أو المتصفح الداخلي. افتح التطبيق في متصفح كروم مباشرة واضغط المزامنة هناك.';
      } else if (
        code === 'auth/popup-closed-by-user' ||
        raw.includes('popup-closed-by-user') ||
        raw.includes('cancelled-popup-request')
      ) {
        message =
          'المتصفح الداخلي أغلق نافذة تسجيل الدخول قبل إكمالها. اضغط «الدخول بالتحويل المباشر» أو اضغط القائمة (⋮) بالأعلى واختر «الفتح في متصفح Chrome».';
      } else if (code === 'auth/popup-blocked' || raw.includes('popup-blocked')) {
        message =
          'قام المتصفح بحظر النافذة المنبثقة. اضغط «الدخول بالتحويل المباشر» أو افتح الصفحة في متصفح كروم.';
      } else if (code === 'auth/unauthorized-domain' || raw.includes('unauthorized-domain')) {
        message =
          'هذا الرابط غير مضاف بعد ضمن النطاقات المصرح بها في Firebase Auth. افتح الرابط الرئيسي للمتجر.';
      }

      setCloudAuthErrorHelp({
        message,
        openChromeHref: currentChromeHref,
        canTryRedirect: !isInsideIframe,
        canCopyLink: true,
      });
      return {
        ok: false,
        error: message,
        openChromeHref: currentChromeHref,
      };
    }
  }, []);

  const handleManualCloudSync = useCallback(async () => {
    if (!isCloudAdminRef.current) {
      const res = await handleGoogleAdminSignIn();
      if (!res.ok) {
        if (res.error) {
          showToast(
            res.error,
            'error',
            res.openChromeHref
              ? { label: 'فتح في متصفح كروم', href: res.openChromeHref }
              : undefined
          );
        }
        return;
      }
    }
    setCloudSyncing(true);
    try {
      await syncFullStateToFirestore({
        products: productsRef.current,
        location: locationRef.current,
        stockAlerts: alertSettingsRef.current,
        adminPin: adminPinRef.current,
        fingerprintConfig: fingerprintConfigRef.current,
        subAccounts: subAccountsRef.current,
        eyePrints: eyePrintsRef.current,
        purchaseOrders: purchaseOrdersRef.current,
        completedOrders: completedOrdersRef.current,
        replaceExistingCatalog: true,
      });
      hasCloudProductsRef.current = productsRef.current.length > 0;
      showToast(
        `تمت مزامنة ${productsRef.current.length} صنف وبصمات العين وبيانات الصيدلية إلى قاعدة البيانات.`
      );
    } catch (err) {
      console.error('Manual cloud sync error:', err);
      showToast('تعذر رفع البيانات إلى السحابة. تحقق من الاتصال وأعد المحاولة.', 'error');
    } finally {
      setCloudSyncing(false);
    }
  }, [handleGoogleAdminSignIn, showToast]);

  const handlePullFromCloud = useCallback(async () => {
    if (!isCloudAdminRef.current) return;
    setCloudSyncing(true);
    try {
      const cloudAdminData = await loadAdminPrivateData();
      if (cloudAdminData.offline) {
        showToast(
          'تعذر الوصول إلى قاعدة البيانات حاليًا (الشبكة متقطعة) — تحقق من الإنترنت وأعد المحاولة.',
          'error'
        );
        return;
      }
      privateProductMapRef.current = cloudAdminData.privateProductMap;
      if (cloudAdminData.privateProductMap.size > 0) {
        setProducts((prev) => {
          const merged = mergePrivateDetails(prev);
          saveProducts(merged);
          return merged;
        });
      }
      if (cloudAdminData.subAccounts) {
        setSubAccounts(cloudAdminData.subAccounts);
        saveSubAccounts(cloudAdminData.subAccounts);
      }
      if (cloudAdminData.eyePrints) {
        setEyePrints(cloudAdminData.eyePrints);
        saveEyePrints(cloudAdminData.eyePrints);
      }
      if (cloudAdminData.purchaseOrders) {
        setPurchaseOrders(cloudAdminData.purchaseOrders);
        savePurchaseOrders(cloudAdminData.purchaseOrders);
      }
      if (cloudAdminData.completedOrders) {
        setCompletedOrders(cloudAdminData.completedOrders);
        saveCompletedOrders(cloudAdminData.completedOrders);
      }
      if (cloudAdminData.stockAlerts) {
        setAlertSettings(cloudAdminData.stockAlerts);
        saveStockAlertSettings(cloudAdminData.stockAlerts);
      }
      if (cloudAdminData.adminPin) {
        setAdminPin(cloudAdminData.adminPin);
        saveAdminPin(cloudAdminData.adminPin);
      }
      if (cloudAdminData.fingerprintConfig) {
        setFingerprintConfig(cloudAdminData.fingerprintConfig);
        saveAdminFingerprint(cloudAdminData.fingerprintConfig);
      }
      showToast('تم تحديث وسحب أحدث البيانات من قاعدة البيانات السحابية بنجاح.');
    } catch (err) {
      console.error('Pull from cloud error:', err);
      showToast('تعذر سحب البيانات من السحابة حاليًا.', 'error');
    } finally {
      setCloudSyncing(false);
    }
  }, [mergePrivateDetails, showToast]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.actionHref ? 7500 : 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleAppendScheduledLog = useCallback(
    (entry: Omit<ScheduledAlertRunLog, 'id'>) => {
      const next = appendScheduledAlertLog(entry);
      setScheduledLogs(next);
    },
    []
  );

  const handleClearScheduledLogs = useCallback(() => {
    const next = clearScheduledAlertLogs();
    setScheduledLogs(next);
  }, []);

  useEffect(() => {
    const checkAndRunScheduledSummary = async () => {
      const due = findDueScheduledSlotKey(alertSettings, new Date());
      if (!due) return;
      if (processingScheduledSlotRef.current === due.slotKey) return;
      processingScheduledSlotRef.current = due.slotKey;

      const updatedSettings: StockAlertSettings = {
        ...alertSettings,
        lastScheduledRunSlot: due.slotKey,
      };
      setAlertSettings(updatedSettings);
      saveStockAlertSettings(updatedSettings);

      const currentLow = getLowStockProducts(products, updatedSettings.defaultMinThreshold);
      const currentExpired = updatedSettings.scheduledIncludeExpired
        ? getExpiredProducts(products)
        : [];

      if (
        currentLow.length === 0 &&
        currentExpired.length === 0 &&
        !updatedSettings.scheduledIncludeZeroLowStock
      ) {
        handleAppendScheduledLog({
          slotKey: due.slotKey,
          scheduledTime: due.scheduledTime,
          executedAt: Date.now(),
          lowStockCount: 0,
          expiredCount: 0,
          status: 'skipped_clean',
          message: 'تم الفحص المجدول — المخزون سليم ولا توجد نواقص.',
        });
        return;
      }

      if (updatedSettings.browserNotificationsEnabled && currentLow.length > 0) {
        triggerBrowserStockNotification(currentLow, location.name);
      }

      const cleanEmail = updatedSettings.pharmacistEmail.trim();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        handleAppendScheduledLog({
          slotKey: due.slotKey,
          scheduledTime: due.scheduledTime,
          executedAt: Date.now(),
          lowStockCount: currentLow.length,
          expiredCount: currentExpired.length,
          status: 'error',
          message: 'حان موعد الفحص المجدول لكن البريد الإلكتروني للصيدلي غير مضبوط.',
        });
        return;
      }

      const res = await dispatchScheduledStockSummary({
        settings: updatedSettings,
        products,
        pharmacyName: location.name,
        scheduledTime: due.scheduledTime,
      });

      handleAppendScheduledLog({
        slotKey: due.slotKey,
        scheduledTime: due.scheduledTime,
        executedAt: Date.now(),
        lowStockCount: res.lowStockCount,
        expiredCount: res.expiredCount,
        status: !res.ok ? 'error' : res.sentViaServer ? 'sent_server' : 'mailto_ready',
        message: res.message,
        mailtoUrl: res.sentViaServer ? undefined : res.mailtoUrl,
      });

      if (res.ok) {
        if (res.sentViaServer) {
          showToast(
            `تقرير الفحص المجدول (${formatTimeArabic12h(due.scheduledTime)}): ${res.message}`
          );
        } else {
          showToast(
            `تقرير الفحص المجدول (${formatTimeArabic12h(due.scheduledTime)}) جاهز للإرسال بالبريد.`,
            'success',
            { label: 'فتح وإرسال التقرير', href: res.mailtoUrl }
          );
        }
      }
    };

    void checkAndRunScheduledSummary();
    const intervalId = window.setInterval(() => {
      void checkAndRunScheduledSummary();
    }, 15000);

    return () => window.clearInterval(intervalId);
  }, [alertSettings, products, location.name, handleAppendScheduledLog]);

  const notifyLowStockItems = (triggeredItems: LowStockItemSummary[]) => {
    if (triggeredItems.length === 0) return;

    if (alertSettings.browserNotificationsEnabled) {
      triggerBrowserStockNotification(triggeredItems, location.name);
    }

    if (
      alertSettings.emailAlertsEnabled &&
      alertSettings.emailDeliveryMode !== 'scheduled' &&
      alertSettings.pharmacistEmail
    ) {
      void dispatchEmailStockAlert(alertSettings, triggeredItems, location.name).then((res) => {
        if (res.sentViaServer) {
          showToast(res.message);
        }
      });
    }
  };

  const handleUpdatePurchaseOrders = (nextOrders: PurchaseOrder[]) => {
    setPurchaseOrders(nextOrders);
    savePurchaseOrders(nextOrders);
    if (isCloudAdminRef.current) {
      void syncPurchaseOrdersToFirestore(nextOrders).catch((err) => console.error(err));
    }
  };

  const runAutoPurchaseOrderGeneration = (targetProducts: PharmacyProduct[]): number => {
    const { nextOrders, newlyGenerated } = buildPurchaseOrdersForLowStock(
      targetProducts,
      alertSettings,
      purchaseOrders
    );
    setPurchaseOrders(nextOrders);
    savePurchaseOrders(nextOrders);
    if (isCloudAdminRef.current && newlyGenerated.length > 0) {
      void syncPurchaseOrdersToFirestore(nextOrders).catch((err) => console.error(err));
    }
    return newlyGenerated.length;
  };

  const handleSaveProduct = (productData: PharmacyProduct, isEdit: boolean) => {
    if (!canManage) return;
    if (isEdit && !activePermissions.manageProducts && !activePermissions.managePricing) return;
    if (!isEdit && !activePermissions.manageProducts) return;
    const updated = isEdit
      ? products.map((item) => (item.id === productData.id ? productData : item))
      : [productData, ...products];

    const result = saveProducts(updated);
    if (!result.ok && result.error) {
      showToast(result.error, 'error');
      return;
    }
    if (productData.purchasePrice !== undefined || productData.supplierEmail) {
      privateProductMapRef.current.set(productData.id, {
        purchasePrice: productData.purchasePrice,
        supplierEmail: productData.supplierEmail,
      });
    } else {
      privateProductMapRef.current.delete(productData.id);
    }
    setProducts(updated);
    setEditingProduct(null);
    if (isCloudAdminRef.current) {
      void upsertProductToFirestore(productData).catch((err) => {
        console.error('Product cloud sync failed:', err);
        showToast('تم الحفظ محليًا، لكن تعذر رفع الصنف للسحابة.', 'error');
      });
    }

    const triggered = getLowStockProducts([productData], alertSettings.defaultMinThreshold);
    if (triggered.length > 0) {
      let poNotice = '';
      if (alertSettings.autoGeneratePurchaseOrder) {
        const createdCount = runAutoPurchaseOrderGeneration([productData]);
        poNotice =
          createdCount > 0
            ? ' وتم توليد طلب شراء تلقائي للمورد.'
            : ' وتم تحديث مسودة طلب الشراء للمورد.';
      }
      showToast(
        `تنبيه مخزون: كمية «${productData.name}» (${productData.quantity}) وصلت للحد الأدنى (${triggered[0].threshold}).${poNotice}`
      );
      notifyLowStockItems(triggered);
    } else {
      showToast(isEdit ? 'تم تحديث بيانات المنتج بنجاح.' : 'تمت إضافة المنتج وحفظه بنجاح.');
    }
  };

  const handleBulkImportProducts = (importedProducts: PharmacyProduct[]) => {
    if (!canManage || !activePermissions.importPdf || importedProducts.length === 0) return;
    const updated = [...importedProducts, ...products];
    const result = saveProducts(updated);
    if (!result.ok && result.error) {
      showToast(result.error, 'error');
      return;
    }
    setProducts(updated);
    if (isCloudAdminRef.current) {
      void upsertProductsBatchToFirestore(importedProducts, false).catch((err) => {
        console.error('PDF cloud sync failed:', err);
        showToast('تم الاستيراد محليًا، لكن تعذر رفع الأصناف للسحابة.', 'error');
      });
    }
    const triggered = getLowStockProducts(importedProducts, alertSettings.defaultMinThreshold);
    let poNotice = '';
    if (triggered.length > 0 && alertSettings.autoGeneratePurchaseOrder) {
      const createdCount = runAutoPurchaseOrderGeneration(importedProducts);
      if (createdCount > 0) {
        poNotice = ` كما تم توليد ${createdCount} طلب شراء تلقائي للموردين.`;
      }
    }
    showToast(`تم استيراد ${importedProducts.length} صنف من ملف PDF وحفظهم بنجاح.${poNotice}`);
    notifyLowStockItems(triggered);
  };

  const handleAddWebSearchProducts = (webProducts: PharmacyProduct[]) => {
    if (!canManage || !activePermissions.importPdf || webProducts.length === 0) return;
    const updated = [...webProducts, ...products];
    const result = saveProducts(updated);
    if (!result.ok && result.error) {
      showToast(result.error, 'error');
      return;
    }
    setProducts(updated);
    if (isCloudAdminRef.current) {
      void upsertProductsBatchToFirestore(webProducts, false).catch((err) => {
        console.error('Web search cloud sync failed:', err);
      });
    }
    const triggered = getLowStockProducts(webProducts, alertSettings.defaultMinThreshold);
    let poNotice = '';
    if (triggered.length > 0 && alertSettings.autoGeneratePurchaseOrder) {
      const createdCount = runAutoPurchaseOrderGeneration(webProducts);
      if (createdCount > 0) {
        poNotice = ` وتم توليد ${createdCount} طلب شراء تلقائي.`;
      }
    }
    showToast(`تمت إضافة ${webProducts.length} صنف من نتائج البحث وحفظهم بنجاح.${poNotice}`);
    notifyLowStockItems(triggered);
  };

  const handleDeleteProduct = (productId: string) => {
    if (!canManage || !activePermissions.manageProducts) return;
    const updated = products.filter((item) => item.id !== productId);
    const result = saveProducts(updated);
    if (!result.ok && result.error) {
      showToast(result.error, 'error');
      return;
    }
    privateProductMapRef.current.delete(productId);
    setProducts(updated);
    if (isCloudAdminRef.current) {
      void deleteProductFromFirestore(productId).catch((err) => {
        console.error('Delete cloud sync failed:', err);
        showToast('تم الحذف محليًا، لكن تعذر الحذف من السحابة.', 'error');
      });
    }
    showToast('تم حذف المنتج بنجاح.');
  };

  const handleRestoreDefaults = () => {
    if (!canManage || !activePermissions.manageProducts) return;
    const result = saveProducts(DEFAULT_PRODUCTS);
    if (!result.ok && result.error) {
      showToast(result.error, 'error');
      return;
    }
    setProducts(DEFAULT_PRODUCTS);
    if (isCloudAdminRef.current) {
      void upsertProductsBatchToFirestore(DEFAULT_PRODUCTS, true).catch((err) =>
        console.error(err)
      );
    }
    showToast('تمت استعادة المنتجات التجريبية الافتراضية.');
  };

  const handleSaveLocation = (updatedLocation: PharmacyLocation) => {
    if (!canManage || !activePermissions.manageLocation) return;
    const result = savePharmacyLocation(updatedLocation);
    if (!result.ok && result.error) {
      showToast(result.error, 'error');
      return;
    }
    setLocation(updatedLocation);
    if (isCloudAdminRef.current) {
      void saveLocationToFirestore(updatedLocation).catch((err) => {
        console.error('Location cloud sync failed:', err);
        showToast('تم حفظ الموقع محليًا، لكن تعذر رفعه للسحابة.', 'error');
      });
    }
    showToast('تم حفظ بيانات وموقع الصيدلية بنجاح.');
  };

  const handleExportCsv = (productsToExport: PharmacyProduct[]) => {
    if (!canManage || !activePermissions.exportData) {
      showToast('ليس لديك صلاحية «تصدير البيانات» على هذا الحساب.', 'error');
      return;
    }
    const exported = exportProductsToCsv(productsToExport, location.name);
    if (!exported) {
      showToast('لا توجد منتجات متاحة للتصدير حاليًا.', 'error');
      return;
    }
    showToast(`تم تصدير ${productsToExport.length} صنف إلى ملف CSV بنجاح.`);
  };

  const handleDownloadJsonBackup = () => {
    if (!canManage || !activePermissions.exportData) {
      showToast('ليس لديك صلاحية «تصدير البيانات» على هذا الحساب.', 'error');
      return { ok: false, filename: '', exportedAt: '' };
    }
    const res = exportFullDatabaseBackupJson({
      products,
      location,
      stockAlerts: alertSettings,
      fingerprint: fingerprintConfig,
      purchaseOrders,
      favoriteIds,
      subAccounts,
      completedOrders,
      eyePrints,
    });
    showToast('تم تحميل النسخة الاحتياطية الكاملة بصيغة JSON بنجاح.');
    return res;
  };

  const handleRestoreJsonBackup = (backup: PharmacyDatabaseBackup) => {
    if (!canManage || !activePermissions.exportData) return;
    const prodRes = saveProducts(backup.data.products);
    if (!prodRes.ok && prodRes.error) {
      showToast(prodRes.error, 'error');
      return;
    }
    const locRes = savePharmacyLocation(backup.data.location);
    if (!locRes.ok && locRes.error) {
      showToast(locRes.error, 'error');
      return;
    }
    saveStockAlertSettings(backup.data.settings.stockAlerts);
    saveAdminFingerprint(backup.data.settings.fingerprint);
    savePurchaseOrders(backup.data.purchaseOrders);
    saveFavoriteIds(backup.data.favoriteIds);
    if (Array.isArray(backup.data.subAccounts)) {
      saveSubAccounts(backup.data.subAccounts);
      setSubAccounts(backup.data.subAccounts);
    }
    if (Array.isArray(backup.data.completedOrders)) {
      saveCompletedOrders(backup.data.completedOrders);
      setCompletedOrders(backup.data.completedOrders);
    }
    if (Array.isArray(backup.data.eyePrints)) {
      saveEyePrints(backup.data.eyePrints);
      setEyePrints(backup.data.eyePrints);
    }

    setProducts(backup.data.products);
    setLocation(backup.data.location);
    setAlertSettings(backup.data.settings.stockAlerts);
    setFingerprintConfig(backup.data.settings.fingerprint);
    setPurchaseOrders(backup.data.purchaseOrders);
    setFavoriteIds(backup.data.favoriteIds);

    if (isCloudAdminRef.current) {
      void syncFullStateToFirestore({
        products: backup.data.products,
        location: backup.data.location,
        stockAlerts: backup.data.settings.stockAlerts,
        adminPin: adminPinRef.current,
        fingerprintConfig: backup.data.settings.fingerprint,
        subAccounts: Array.isArray(backup.data.subAccounts)
          ? backup.data.subAccounts
          : subAccountsRef.current,
        eyePrints: Array.isArray(backup.data.eyePrints)
          ? backup.data.eyePrints
          : eyePrintsRef.current,
        purchaseOrders: backup.data.purchaseOrders,
        completedOrders: Array.isArray(backup.data.completedOrders)
          ? backup.data.completedOrders
          : completedOrdersRef.current,
        replaceExistingCatalog: true,
      }).catch((err) => console.error('Backup restore cloud sync failed:', err));
    }

    showToast(
      `تمت استعادة النسخة الاحتياطية (${backup.summary.productsCount} صنف والإعدادات والموقع) بنجاح.`
    );
  };

  const handleSaveSubAccounts = (nextAccounts: PharmacistAccount[]) => {
    if (!canManage || !activePermissions.manageSubAccounts) return;
    setSubAccounts(nextAccounts);
    saveSubAccounts(nextAccounts);
    if (isCloudAdminRef.current) {
      void syncSubAccountsToFirestore(nextAccounts).catch((err) => console.error(err));
    }
  };

  const handleAttendanceUpdateSubAccounts = (nextAccounts: PharmacistAccount[]) => {
    setSubAccounts(nextAccounts);
    saveSubAccounts(nextAccounts);
    if (isCloudAdminRef.current) {
      void syncSubAccountsToFirestore(nextAccounts).catch((err) => console.error(err));
    }
  };

  const handleRecordCompletedOrder = (
    order: CompletedSaleOrder,
    deductInventory = false
  ) => {
    const nextOrders = [order, ...completedOrders];
    setCompletedOrders(nextOrders);
    saveCompletedOrders(nextOrders);
    if (isCloudAdminRef.current) {
      void upsertCompletedOrderToFirestore(order).catch((err) => console.error(err));
    }

    if (deductInventory) {
      const qtyMap = new Map<string, number>();
      for (const item of order.items) {
        qtyMap.set(item.productId, (qtyMap.get(item.productId) || 0) + item.quantity);
      }
      const nextProducts = products.map((product) => {
        const soldQty = qtyMap.get(product.id);
        if (!soldQty) return product;
        return {
          ...product,
          quantity: Math.max(0, product.quantity - soldQty),
        };
      });
      saveProducts(nextProducts);
      setProducts(nextProducts);

      const touchedProducts = nextProducts.filter((p) => qtyMap.has(p.id));
      if (isCloudAdminRef.current && touchedProducts.length > 0) {
        void upsertProductsBatchToFirestore(touchedProducts, false).catch((err) =>
          console.error(err)
        );
      }
      const triggered = getLowStockProducts(
        touchedProducts,
        alertSettings.defaultMinThreshold
      );
      if (triggered.length > 0) {
        if (alertSettings.autoGeneratePurchaseOrder) {
          runAutoPurchaseOrderGeneration(touchedProducts);
        }
        notifyLowStockItems(triggered);
      }
    }

    showToast(`تم تسجيل الطلب المكتمل (${order.orderNumber}) في تقارير المبيعات.`);
  };

  const handleDeleteCompletedOrder = (orderId: string) => {
    if (!canManage || !activePermissions.manageProducts) return;
    const nextOrders = completedOrders.filter((o) => o.id !== orderId);
    setCompletedOrders(nextOrders);
    saveCompletedOrders(nextOrders);
    if (isCloudAdminRef.current) {
      void deleteCompletedOrderFromFirestore(orderId).catch((err) => console.error(err));
    }
    showToast('تم حذف سجل الطلب من التقارير.');
  };

  const handleResetSampleOrders = () => {
    if (!canManage || !activePermissions.manageProducts) return;
    const seeded = createDefaultCompletedOrders();
    setCompletedOrders(seeded);
    saveCompletedOrders(seeded);
    if (isCloudAdminRef.current) {
      void syncCompletedOrdersBatchToFirestore(seeded).catch((err) => console.error(err));
    }
    showToast('تم تحديث عينة الطلبات المكتملة للشهر الحالي.');
  };

  const handleArchiveOldOrders = (
    remainingOrders: CompletedSaleOrder[],
    summary: {
      archivedCount: number;
      filename: string;
      monthsAgo: number;
      purgedFromDb: boolean;
    }
  ) => {
    if (!canManage || !activePermissions.exportData) return;
    if (summary.purgedFromDb) {
      if (!activePermissions.manageProducts) return;
      setCompletedOrders(remainingOrders);
      saveCompletedOrders(remainingOrders);
      if (isCloudAdminRef.current) {
        void syncCompletedOrdersBatchToFirestore(remainingOrders).catch((err) => console.error(err));
      }
      showToast(
        `تمت أرشفة ${summary.archivedCount} طلب قديم في (${summary.filename}) وتفريغها من قاعدة البيانات.`
      );
    } else {
      showToast(
        `تم تنزيل ملف الأرشيف (${summary.filename}) لـ ${summary.archivedCount} طلب بنجاح.`
      );
    }
  };

  const handleOpenSalesReportsTab = () => {
    setIsCustomerPreview(false);
    setActiveAdminTab('salesReports');
    const catalogEl = document.getElementById('products-catalog');
    if (catalogEl) {
      catalogEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleAdminLoginSuccess = (session: ActiveAuthSession) => {
    setAuthSession(session);
    setIsCustomerPreview(false);
    setIsProformaOpen(false);
    saveAuthSessionDetail(session);
    showToast(
      session.role === 'owner'
        ? 'تم تسجيل الدخول بصلاحيات المدير العام الكاملة.'
        : `مرحبًا ${session.displayName} — تم تفعيل صلاحيات حساب الصيدلي الفرعي.`
    );
    if (
      session.permissions.manageInventoryAlerts &&
      alertSettings.browserNotificationsEnabled &&
      lowStockItems.length > 0
    ) {
      triggerBrowserStockNotification(lowStockItems, location.name);
    }
  };

  const handleSaveAlertSettings = (nextSettings: StockAlertSettings) => {
    setAlertSettings(nextSettings);
    saveStockAlertSettings(nextSettings);
    if (isCloudAdminRef.current) {
      void saveStockAlertsToFirestore(nextSettings).catch((err) => console.error(err));
    }
  };

  const handleAdminLogout = () => {
    setAuthSession(null);
    setIsCustomerPreview(false);
    setIsAddModalOpen(false);
    setIsBarcodePrintOpen(false);
    setIsBarcodeScannerOpen(false);
    setIsStockAlertModalOpen(false);
    setIsPurchaseOrderOpen(false);
    setIsBackupModalOpen(false);
    setIsPdfExportOpen(false);
    setIsSubAccountsModalOpen(false);
    setIsAttendanceSystemOpen(false);
    setIsDbModalOpen(false);
    setPdfExportFilteredSnapshot(null);
    setPendingNewProductBarcode('');
    setEditingProduct(null);
    saveAuthSessionDetail(null);
    if (firebaseUser) {
      void signOutFirebaseAdmin().catch(() => undefined);
    }
    showToast('تم تسجيل الخروج والعودة إلى واجهة العملاء.');
  };

  const handleChangeAdminPin = (newPin: string) => {
    saveAdminPin(newPin);
    setAdminPin(newPin);
    if (isCloudAdminRef.current) {
      void saveAdminSecurityToFirestore({
        pin: newPin,
        fingerprint: fingerprintConfigRef.current,
      }).catch((err) => console.error(err));
    }
    showToast('تم تحديث رمز دخول المدير بنجاح.');
  };

  const handleUpdateFingerprint = (nextConfig: AdminFingerprintConfig) => {
    const mergedConfig: AdminFingerprintConfig = {
      ...fingerprintConfig,
      ...nextConfig,
      attendanceLog: nextConfig.attendanceLog ?? fingerprintConfig.attendanceLog ?? [],
      webAuthnCredentialId:
        nextConfig.webAuthnCredentialId !== undefined
          ? nextConfig.webAuthnCredentialId
          : fingerprintConfig.webAuthnCredentialId,
    };
    saveAdminFingerprint(mergedConfig);
    setFingerprintConfig(mergedConfig);
    if (isCloudAdminRef.current) {
      void saveAdminSecurityToFirestore({
        pin: adminPinRef.current,
        fingerprint: mergedConfig,
      }).catch((err) => console.error(err));
    }
  };

  const handleSaveEyePrint = (profile: EyePrintProfile) => {
    const next = [profile, ...eyePrintsRef.current.filter((item) => item.id !== profile.id)];
    saveEyePrints(next);
    setEyePrints(next);
    if (isCloudAdminRef.current) {
      void upsertEyePrintToFirestore(profile).catch((err) => {
        console.error('Eye print cloud sync failed:', err);
        showToast('تم حفظ بصمة العين محليًا، لكن تعذر رفعها للسحابة.', 'error');
      });
    }
    showToast(`تم تسجيل وحفظ بصمة العين (${profile.label}) بنجاح.`);
  };

  const handleDeleteEyePrint = (eyePrintId: string) => {
    const next = eyePrintsRef.current.filter((item) => item.id !== eyePrintId);
    saveEyePrints(next);
    setEyePrints(next);
    if (isCloudAdminRef.current) {
      void deleteEyePrintFromFirestore(eyePrintId).catch((err) => {
        console.error('Eye print cloud delete failed:', err);
      });
    }
    showToast('تم حذف بصمة العين المسجلة.');
  };

  const handleOpenAddModal = () => {
    if (!canManage || !activePermissions.manageProducts) return;
    setEditingProduct(null);
    setPendingNewProductBarcode('');
    setIsAddModalOpen(true);
  };

  const handleOpenEditModal = (product: PharmacyProduct) => {
    if (!canManage || (!activePermissions.manageProducts && !activePermissions.managePricing)) return;
    setPendingNewProductBarcode('');
    setEditingProduct(product);
    setIsAddModalOpen(true);
  };

  const handleToggleFavorite = (productId: string) => {
    const exists = favoriteIds.includes(productId);
    const updated = exists
      ? favoriteIds.filter((id) => id !== productId)
      : [productId, ...favoriteIds];
    setFavoriteIds(updated);
    saveFavoriteIds(updated);
    showToast(
      exists ? 'تمت إزالة الصنف من قائمتك المفضلة.' : 'تم حفظ الصنف في قائمتك المفضلة.'
    );
  };

  const handleClearFavorites = () => {
    setFavoriteIds([]);
    saveFavoriteIds([]);
    showToast('تم إفراغ قائمة المفضلة.');
  };

  const handleAddToCart = (productId: string) => {
    const targetProduct = products.find((p) => p.id === productId);
    const existing = orderCart.find((item) => item.productId === productId);
    const nextCart = existing
      ? orderCart.map((item) =>
          item.productId === productId ? { ...item, quantity: item.quantity + 1 } : item
        )
      : [...orderCart, { productId, quantity: 1 }];
    setOrderCart(nextCart);
    saveOrderCart(nextCart);
    showToast(
      targetProduct
        ? `تمت إضافة «${targetProduct.name}» إلى الفاتورة المبدئية.`
        : 'تمت إضافة الصنف إلى الفاتورة المبدئية.'
    );
  };

  const handleUpdateCartQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      const nextCart = orderCart.filter((item) => item.productId !== productId);
      setOrderCart(nextCart);
      saveOrderCart(nextCart);
      return;
    }
    const nextCart = orderCart.map((item) =>
      item.productId === productId ? { ...item, quantity } : item
    );
    setOrderCart(nextCart);
    saveOrderCart(nextCart);
  };

  const handleRemoveCartItem = (productId: string) => {
    const nextCart = orderCart.filter((item) => item.productId !== productId);
    setOrderCart(nextCart);
    saveOrderCart(nextCart);
  };

  const handleClearCart = () => {
    setOrderCart([]);
    saveOrderCart([]);
    showToast('تم تفريغ أصناف الفاتورة المبدئية.');
  };

  const closeAddModal = useCallback(() => {
    setIsAddModalOpen(false);
    setEditingProduct(null);
    setPendingNewProductBarcode('');
  }, []);
  const closePdfImport = useCallback(() => setIsPdfImportOpen(false), []);
  const closeDetailsModal = useCallback(() => setDetailsProduct(null), []);
  const closeFavoritesModal = useCallback(() => setIsFavoritesOpen(false), []);
  const closeInquiryModal = useCallback(() => setInquiryProduct(null), []);
  const closeAuthModal = useCallback(() => setAuthModalMode(null), []);
  const closeBarcodeScanner = useCallback(() => setIsBarcodeScannerOpen(false), []);
  const closeBarcodePrint = useCallback(() => {
    setIsBarcodePrintOpen(false);
    setBarcodeTargetProducts(null);
  }, []);
  const closeProformaModal = useCallback(() => setIsProformaOpen(false), []);
  const closePurchaseOrderModal = useCallback(() => setIsPurchaseOrderOpen(false), []);
  const closeStockAlertModal = useCallback(() => setIsStockAlertModalOpen(false), []);
  const closeBackupModal = useCallback(() => setIsBackupModalOpen(false), []);
  const closePdfExportModal = useCallback(() => {
    setIsPdfExportOpen(false);
    setPdfExportFilteredSnapshot(null);
  }, []);
  const closeSubAccountsModal = useCallback(() => setIsSubAccountsModalOpen(false), []);
  const closeAttendanceSystem = useCallback(() => setIsAttendanceSystemOpen(false), []);
  const closeDbModal = useCallback(() => setIsDbModalOpen(false), []);
  const closeShareModal = useCallback(() => {
    setIsShareModalOpen(false);
    setShareTargetProduct(null);
  }, []);

  const handleOpenShareModal = useCallback((product?: PharmacyProduct | null) => {
    setShareTargetProduct(product || null);
    setIsShareModalOpen(true);
  }, []);

  const handleOpenPdfExport = (filteredToExport?: PharmacyProduct[]) => {
    if (!canManage || !activePermissions.exportData) {
      showToast('ليس لديك صلاحية «تصدير البيانات» على هذا الحساب.', 'error');
      return;
    }
    setPdfExportFilteredSnapshot(
      filteredToExport && filteredToExport.length > 0 ? filteredToExport : products
    );
    setIsPdfExportOpen(true);
  };

  const handleOpenBarcodePrint = (targetProducts?: PharmacyProduct[]) => {
    if (!canManage || !activePermissions.manageInventoryAlerts) return;
    setBarcodeTargetProducts(targetProducts && targetProducts.length > 0 ? targetProducts : null);
    setIsBarcodePrintOpen(true);
  };

  return (
    <>
      <div
        className={`min-h-screen flex flex-col bg-white text-slate-900 ${
          (isBarcodePrintOpen && canManage) ||
          (isPdfExportOpen && canManage) ||
          (isProformaOpen && !canManage) ||
          (isPurchaseOrderOpen && canManage) ||
          isAttendanceSystemOpen
            ? 'print:hidden'
            : ''
        }`}
      >
      <Navbar
        pharmacyName={location.name}
        canManage={canManage}
        canAddProduct={activePermissions.manageProducts}
        onOpenAddModal={handleOpenAddModal}
        onOpenAdminLogin={() => setAuthModalMode('login')}
        onOpenShareModal={() => handleOpenShareModal(null)}
      />

      {/* Admin / Pharmacist Control Strip */}
      {isAdmin && (
        <div className="bg-slate-900 text-white border-b border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-400 shrink-0" aria-hidden="true" />
              <span className="font-semibold">
                {isCustomerPreview
                  ? 'معاينة واجهة العميل (أدوات الإدارة مخفية مؤقتًا)'
                  : authSession?.role === 'owner'
                    ? 'صلاحيات المدير العام مفعلة — تحكم كامل بجميع الأدوات'
                    : `حساب صيدلي فرعي: ${authSession?.displayName} (${authSession?.roleTitle})`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canManage && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsBarcodeScannerOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-teal-700 hover:bg-teal-600 text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <ScanBarcode className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>مسح باركود</span>
                  </button>
                  {activePermissions.importPdf && (
                    <a
                      href="#admin-web-search"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium transition-colors whitespace-nowrap"
                    >
                      <Search className="w-3.5 h-3.5 text-teal-400 shrink-0" aria-hidden="true" />
                      <span>بحث الأصناف من الإنترنت</span>
                    </a>
                  )}
                  {activePermissions.manageInventoryAlerts && (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsStockAlertModalOpen(true)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                          lowStockItems.length > 0
                            ? 'bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
                        }`}
                      >
                        <BellRing
                          className={`w-3.5 h-3.5 shrink-0 ${
                            lowStockItems.length > 0 ? 'text-amber-300' : 'text-teal-400'
                          }`}
                          aria-hidden="true"
                        />
                        <span>
                          تنبيهات المخزون{lowStockItems.length > 0 ? ` (${lowStockItems.length})` : ''}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPurchaseOrderOpen(true)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                          draftPoCount > 0
                            ? 'bg-teal-600/30 hover:bg-teal-600/40 border border-teal-400/50 text-teal-100'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
                        }`}
                      >
                        <ClipboardList className="w-3.5 h-3.5 text-teal-400 shrink-0" aria-hidden="true" />
                        <span>
                          طلبات الشراء{draftPoCount > 0 ? ` (${draftPoCount})` : ''}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenBarcodePrint()}
                        disabled={products.length === 0}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        <Barcode className="w-3.5 h-3.5 text-teal-400 shrink-0" aria-hidden="true" />
                        <span>طباعة الباركود</span>
                      </button>
                    </>
                  )}
                  {activePermissions.importPdf && (
                    <button
                      type="button"
                      onClick={() => setIsPdfImportOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <FileUp className="w-3.5 h-3.5 text-teal-400 shrink-0" aria-hidden="true" />
                      <span>استيراد PDF</span>
                    </button>
                  )}
                  {activePermissions.exportData && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleOpenPdfExport(products)}
                        disabled={products.length === 0}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        <FileDown className="w-3.5 h-3.5 text-teal-400 shrink-0" aria-hidden="true" />
                        <span>تصدير الأصناف PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsBackupModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <DatabaseBackup className="w-3.5 h-3.5 text-teal-400 shrink-0" aria-hidden="true" />
                        <span>نسخة احتياطية JSON</span>
                      </button>
                    </>
                  )}
                  {activePermissions.manageSubAccounts && (
                    <button
                      type="button"
                      onClick={() => setIsSubAccountsModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer tabular-nums"
                    >
                      <Users className="w-3.5 h-3.5 text-teal-400 shrink-0" aria-hidden="true" />
                      <span>حسابات الصيادلة ({subAccounts.length})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsAttendanceSystemOpen(true)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                      activeClockedInCount > 0
                        ? 'bg-teal-600/30 border border-teal-400/50 text-teal-100'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
                    }`}
                  >
                    <Fingerprint className="w-3.5 h-3.5 text-teal-400 shrink-0" aria-hidden="true" />
                    <span>
                      نظام البصمة{activeClockedInCount > 0 ? ` (${activeClockedInCount})` : ''}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenSalesReportsTab}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                      activeAdminTab === 'salesReports'
                        ? 'bg-teal-600/30 border border-teal-400/50 text-teal-100'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5 text-teal-400 shrink-0" aria-hidden="true" />
                    <span>تقارير المبيعات ({completedOrders.length})</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => handleOpenShareModal(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-teal-800 hover:bg-teal-700 text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>مشاركة رابط المتجر</span>
              </button>

              <button
                type="button"
                onClick={() => setIsCustomerPreview((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-teal-400 shrink-0" aria-hidden="true" />
                <span>{isCustomerPreview ? 'العودة لوضع الإدارة' : 'معاينة كعميل'}</span>
              </button>

              {activePermissions.manageSubAccounts && (
                <>
                  <button
                    type="button"
                    onClick={() => setAuthModalMode('eyeprint-setup')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                      eyePrints.length > 0
                        ? 'bg-teal-600/25 hover:bg-teal-600/35 border border-teal-400/40 text-teal-100'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5 text-teal-400 shrink-0" aria-hidden="true" />
                    <span>بصمة العين ({eyePrints.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAuthModalMode('fingerprint-setup')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      fingerprintConfig.enabled
                        ? 'bg-teal-600/25 hover:bg-teal-600/35 border border-teal-400/40 text-teal-100'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
                    }`}
                  >
                    <Fingerprint className="w-3.5 h-3.5 text-teal-400 shrink-0" aria-hidden="true" />
                    <span>{fingerprintConfig.enabled ? 'بصمة الشاشة (مفعلة)' : 'بصمة الشاشة'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAuthModalMode('change-pin')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-teal-400 shrink-0" aria-hidden="true" />
                    <span>تغيير الرمز</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setIsDbModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                <Database className="w-3.5 h-3.5 text-teal-400 shrink-0" aria-hidden="true" />
                <span>ربط قاعدة البيانات</span>
              </button>

              {isCloudAdmin ? (
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={() => void handleManualCloudSync()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                >
                  {cloudSyncing ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <Cloud className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{cloudSyncing ? 'جاري المزامنة...' : 'مزامنة السحابة للجميع'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={() =>
                    void handleGoogleAdminSignIn().then((res) => {
                      if (!res.ok && res.error) {
                        showToast(
                          res.error,
                          'error',
                          res.openChromeHref
                            ? { label: 'فتح في متصفح كروم', href: res.openChromeHref }
                            : undefined
                        );
                      }
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <CloudOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>تفعيل المزامنة السحابية (Google)</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleAdminLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-rose-700/90 hover:bg-rose-700 text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>خروج</span>
              </button>
            </div>
          </div>

          {canManage && !isCloudAdmin && (
            <div className="bg-amber-950/90 border-t border-amber-700/50 text-amber-100">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  تنبيه المزامنة: أنت مسجل دخول محليًا فقط — اضغط «تفعيل المزامنة السحابية (Google)» لرفع بياناتك إلى قاعدة البيانات فتظهر تلقائيًا لكل من يفتح التطبيق من أي رابط أو هاتف.
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void handleGoogleAdminSignIn().then((res) => {
                      if (!res.ok && res.error) {
                        showToast(
                          res.error,
                          'error',
                          res.openChromeHref
                            ? { label: 'فتح في متصفح كروم', href: res.openChromeHref }
                            : undefined
                        );
                      }
                    })
                  }
                  className="px-3 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer whitespace-nowrap"
                >
                  ربط جوجل ومزامنة الآن
                </button>
              </div>
              {cloudAuthErrorHelp && (
                <div className="bg-rose-950/95 border-t border-rose-700/60 text-rose-100">
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium leading-relaxed">{cloudAuthErrorHelp.message}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      {cloudAuthErrorHelp.openChromeHref && (
                        <a
                          href={cloudAuthErrorHelp.openChromeHref}
                          target={
                            cloudAuthErrorHelp.openChromeHref.startsWith('intent:')
                              ? undefined
                              : '_blank'
                          }
                          rel={
                            cloudAuthErrorHelp.openChromeHref.startsWith('intent:')
                              ? undefined
                              : 'noopener noreferrer'
                          }
                          className="px-3 py-1.5 rounded bg-teal-600 hover:bg-teal-500 text-white font-bold whitespace-nowrap"
                        >
                          فتح في متصفح كروم
                        </a>
                      )}
                      {cloudAuthErrorHelp.canTryRedirect && (
                        <button
                          type="button"
                          onClick={() => void handleStartRedirectSignIn()}
                          className="px-3 py-1.5 rounded bg-white text-slate-900 hover:bg-slate-100 font-bold cursor-pointer whitespace-nowrap"
                        >
                          الدخول بالتحويل المباشر
                        </button>
                      )}
                      {cloudAuthErrorHelp.canCopyLink && (
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof window === 'undefined') return;
                            void copyTextToClipboard(window.location.href).then((copied) => {
                              showToast(
                                copied
                                  ? 'تم نسخ الرابط — الصقه في متصفح Google Chrome ثم اضغط «تفعيل المزامنة السحابية».'
                                  : 'تعذر النسخ التلقائي — اضغط القائمة (⋮) بالأعلى واختر «الفتح في متصفح Chrome».',
                                copied ? 'success' : 'error'
                              );
                            });
                          }}
                          className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold cursor-pointer whitespace-nowrap"
                        >
                          نسخ الرابط لفتحه في كروم
                        </button>
                      )}
                      {activePermissions.exportData && (
                        <button
                          type="button"
                          onClick={() => handleDownloadJsonBackup()}
                          className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold cursor-pointer whitespace-nowrap"
                        >
                          تنزيل نسخة احتياطية JSON
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <main className="flex-1">
        <HeroSection
          pharmacyName={location.name}
          totalOffersCount={products.length}
          workingHours={location.workingHours}
        />

        {canManage && activePermissions.importPdf && (
          <AdminWebSearchPanel onAddProducts={handleAddWebSearchProducts} />
        )}

        <ProductShowcase
          products={products}
          canManage={canManage}
          permissions={activePermissions}
          defaultMinThreshold={alertSettings.defaultMinThreshold}
          favoriteIds={favoriteIds}
          cartItems={orderCart}
          activeAdminTab={activeAdminTab}
          onAdminTabChange={setActiveAdminTab}
          completedOrders={completedOrders}
          pharmacyName={location.name}
          onRecordCompletedOrder={handleRecordCompletedOrder}
          onDeleteCompletedOrder={handleDeleteCompletedOrder}
          onArchiveOldOrders={handleArchiveOldOrders}
          onResetSampleOrders={handleResetSampleOrders}
          onToggleFavorite={handleToggleFavorite}
          onAddToCart={handleAddToCart}
          onOpenFavoritesModal={() => setIsFavoritesOpen(true)}
          onOpenProformaModal={() => setIsProformaOpen(true)}
          onOpenAddModal={handleOpenAddModal}
          onOpenPdfImport={() =>
            canManage && activePermissions.importPdf && setIsPdfImportOpen(true)
          }
          onOpenBarcodePrint={handleOpenBarcodePrint}
          onOpenBarcodeScanner={() => setIsBarcodeScannerOpen(true)}
          onViewDetails={(product) => setDetailsProduct(product)}
          onInquire={(product) => setInquiryProduct(product)}
          onEditProduct={handleOpenEditModal}
          onDeleteProduct={handleDeleteProduct}
          onRestoreDefaults={handleRestoreDefaults}
          onExportCsv={handleExportCsv}
          onOpenPdfExport={handleOpenPdfExport}
          onExportJsonBackup={handleDownloadJsonBackup}
        />

        <PharmacyLocationSection
          location={location}
          canManage={canManage && activePermissions.manageLocation}
          onSaveLocation={handleSaveLocation}
        />
      </main>

      <footer className="bg-white border-t border-slate-200 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm text-slate-500">
          <p>{location.name} — جميع الحقوق محفوظة</p>
          <div className="flex flex-wrap items-center gap-4">
            <span>{canManage ? 'وضع الإدارة مفعل' : 'واجهة تصفح وطلب العملاء'}</span>
            <button
              type="button"
              onClick={() => handleOpenShareModal(null)}
              className="text-teal-700 hover:text-teal-800 font-semibold cursor-pointer"
            >
              مشاركة رابط المتجر في المتصفح
            </button>
            <button
              type="button"
              onClick={() => setIsAttendanceSystemOpen(true)}
              className="text-slate-700 hover:text-teal-800 font-semibold cursor-pointer"
            >
              نظام البصمة للموظفين
            </button>
            <button
              type="button"
              onClick={() => setIsDbModalOpen(true)}
              className="text-slate-700 hover:text-teal-800 font-semibold cursor-pointer"
            >
              ربط قاعدة البيانات
            </button>
            {!isAdmin && (
              <button
                type="button"
                onClick={() => setAuthModalMode('login')}
                className="text-teal-700 hover:text-teal-800 font-semibold cursor-pointer"
              >
                دخول المدير (بصمة العين / الرمز)
              </button>
            )}
          </div>
        </div>
      </footer>

      {isAddModalOpen && canManage && (activePermissions.manageProducts || activePermissions.managePricing) && (
        <AddProductModal
          isOpen={isAddModalOpen && canManage}
          editingProduct={editingProduct}
          initialBarcode={pendingNewProductBarcode}
          canManageProducts={activePermissions.manageProducts}
          canManagePricing={activePermissions.managePricing}
          onClose={closeAddModal}
          onSaveProduct={handleSaveProduct}
        />
      )}

      {isPdfImportOpen && canManage && activePermissions.importPdf && (
        <PdfImportModal
          isOpen={isPdfImportOpen && canManage}
          canManagePricing={activePermissions.managePricing}
          onClose={closePdfImport}
          onImportProducts={handleBulkImportProducts}
        />
      )}

      {detailsProduct && (
        <ProductDetailsModal
          product={detailsProduct}
          isAdminView={canManage}
          isFavorite={favoriteIds.includes(detailsProduct.id)}
          onToggleFavorite={handleToggleFavorite}
          onClose={closeDetailsModal}
          onOrderProduct={(product) => setInquiryProduct(product)}
          onShareProduct={(product) => handleOpenShareModal(product)}
        />
      )}

      {isFavoritesOpen && !canManage && (
        <FavoritesModal
          isOpen={isFavoritesOpen && !canManage}
          favoriteProducts={favoriteProducts}
          onClose={closeFavoritesModal}
          onRemoveFavorite={handleToggleFavorite}
          onClearFavorites={handleClearFavorites}
          onViewDetails={(product) => setDetailsProduct(product)}
          onOrderProduct={(product) => setInquiryProduct(product)}
        />
      )}

      {inquiryProduct && (
        <OrderInquiryModal
          product={inquiryProduct}
          location={location}
          onAddToProforma={(productId) => {
            handleAddToCart(productId);
            setIsProformaOpen(true);
          }}
          onRecordDirectOrder={(product) => {
            const now = new Date();
            const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
            handleRecordCompletedOrder(
              {
                id: `sale-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                orderNumber: `ORD-${ym}-${String(Date.now()).slice(-4)}`,
                customerName: 'طلب استفسار مباشر',
                source: 'inquiry',
                status: 'completed',
                createdAt: now.getTime(),
                items: [buildSaleOrderItemFromProduct(product, 1)],
              },
              false
            );
          }}
          onClose={closeInquiryModal}
        />
      )}

      {authModalMode !== null && (
        <AdminAuthModal
          isOpen={authModalMode !== null}
          mode={authModalMode || 'login'}
          currentPin={adminPin}
          fingerprintConfig={fingerprintConfig}
          subAccounts={subAccounts}
          eyePrints={eyePrints}
          isAuthenticatedSession={isAdmin}
          firebaseUser={firebaseUser}
          isCloudAdmin={isCloudAdmin}
          onGoogleAdminSignIn={handleGoogleAdminSignIn}
          onGoogleAdminRedirectSignIn={handleStartRedirectSignIn}
          onClose={closeAuthModal}
          onLoginSuccess={handleAdminLoginSuccess}
          onChangePin={handleChangeAdminPin}
          onUpdateFingerprint={handleUpdateFingerprint}
          onSaveEyePrint={handleSaveEyePrint}
          onDeleteEyePrint={handleDeleteEyePrint}
          onOpenAttendanceSystem={() => setIsAttendanceSystemOpen(true)}
          onOpenDatabaseConnection={() => setIsDbModalOpen(true)}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 left-5 right-5 sm:right-auto sm:max-w-md z-50 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium animate-modal-enter flex flex-wrap items-center justify-between gap-2.5 ${
            toast.tone === 'success'
              ? 'bg-slate-900 border-slate-800 text-white'
              : 'bg-rose-700 border-rose-800 text-white'
          }`}
        >
          <span>{toast.message}</span>
          {toast.actionHref && toast.actionLabel && (
            <a
              href={toast.actionHref}
              target={
                toast.actionHref.startsWith('mailto:') || toast.actionHref.startsWith('intent:')
                  ? undefined
                  : '_blank'
              }
              rel={
                toast.actionHref.startsWith('mailto:') || toast.actionHref.startsWith('intent:')
                  ? undefined
                  : 'noopener noreferrer'
              }
              className="inline-flex items-center px-3 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {toast.actionLabel}
            </a>
          )}
        </div>
      )}
      </div>

      {isBarcodePrintOpen && canManage && activePermissions.manageInventoryAlerts && (
        <BarcodePrintModal
          isOpen={isBarcodePrintOpen && canManage}
          products={barcodeTargetProducts || products}
          pharmacyName={location.name}
          onClose={closeBarcodePrint}
        />
      )}

      {isProformaOpen && !canManage && (
        <ProformaInvoiceModal
          isOpen={isProformaOpen && !canManage}
          products={products}
          cartItems={orderCart}
          location={location}
          onUpdateQuantity={handleUpdateCartQuantity}
          onAddProduct={handleAddToCart}
          onRemoveItem={handleRemoveCartItem}
          onClearCart={handleClearCart}
          onCompleteOrder={(order) => {
            handleRecordCompletedOrder(order, false);
            setOrderCart([]);
            saveOrderCart([]);
          }}
          onClose={closeProformaModal}
        />
      )}

      {isPurchaseOrderOpen && canManage && activePermissions.manageInventoryAlerts && (
        <PurchaseOrderModal
          isOpen={isPurchaseOrderOpen && canManage}
          products={products}
          location={location}
          settings={alertSettings}
          purchaseOrders={purchaseOrders}
          onSaveSettings={handleSaveAlertSettings}
          onUpdatePurchaseOrders={handleUpdatePurchaseOrders}
          onGenerateAutoPurchaseOrders={() => runAutoPurchaseOrderGeneration(products)}
          onClose={closePurchaseOrderModal}
        />
      )}

      {isStockAlertModalOpen && canManage && activePermissions.manageInventoryAlerts && (
        <StockAlertModal
          isOpen={isStockAlertModalOpen && canManage}
          products={products}
          pharmacyName={location.name}
          settings={alertSettings}
          scheduledLogs={scheduledLogs}
          onSaveSettings={handleSaveAlertSettings}
          onAppendScheduledLog={handleAppendScheduledLog}
          onClearScheduledLogs={handleClearScheduledLogs}
          onEditProduct={handleOpenEditModal}
          onOpenPurchaseOrders={() => setIsPurchaseOrderOpen(true)}
          onClose={closeStockAlertModal}
        />
      )}

      {isBackupModalOpen && canManage && activePermissions.exportData && (
        <BackupRestoreModal
          isOpen={isBackupModalOpen && canManage}
          products={products}
          location={location}
          stockAlerts={alertSettings}
          fingerprint={fingerprintConfig}
          purchaseOrders={purchaseOrders}
          favoriteIds={favoriteIds}
          onDownloadBackup={handleDownloadJsonBackup}
          onRestoreBackup={handleRestoreJsonBackup}
          onClose={closeBackupModal}
        />
      )}

      {isPdfExportOpen && canManage && activePermissions.exportData && (
        <ProductsPdfExportModal
          isOpen={isPdfExportOpen && canManage}
          allProducts={products}
          filteredProducts={pdfExportFilteredSnapshot || products}
          location={location}
          defaultMinThreshold={alertSettings.defaultMinThreshold}
          onExportSuccess={(count, filename) =>
            showToast(`تم تصدير ${count} صنف إلى ملف PDF (${filename}) بنجاح.`)
          }
          onClose={closePdfExportModal}
        />
      )}

      {isSubAccountsModalOpen && canManage && activePermissions.manageSubAccounts && (
        <SubAccountsModal
          isOpen={isSubAccountsModalOpen && canManage}
          accounts={subAccounts}
          currentSessionAccountId={authSession?.accountId}
          onSaveAccounts={handleSaveSubAccounts}
          onClose={closeSubAccountsModal}
        />
      )}

      {isBarcodeScannerOpen && (
        <BarcodeScannerModal
          isOpen={isBarcodeScannerOpen}
          products={products}
          mode="lookup"
          isAdminView={canManage}
          canAddMissingProduct={canManage && activePermissions.manageProducts}
          onClose={closeBarcodeScanner}
          onProductMatched={(matchedProduct, scannedCode) => {
            setIsBarcodeScannerOpen(false);
            setDetailsProduct(matchedProduct);
            showToast(`تم التعرف على «${matchedProduct.name}» عبر الباركود (${scannedCode}).`);
          }}
          onAddProductWithBarcode={(scannedCode) => {
            if (!canManage || !activePermissions.manageProducts) return;
            setIsBarcodeScannerOpen(false);
            setEditingProduct(null);
            setPendingNewProductBarcode(scannedCode);
            setIsAddModalOpen(true);
          }}
        />
      )}

      {isAttendanceSystemOpen && (
        <FingerprintAttendanceModal
          isOpen={isAttendanceSystemOpen}
          pharmacyName={location.name}
          subAccounts={subAccounts}
          adminPin={adminPin}
          fingerprintConfig={fingerprintConfig}
          authSession={authSession}
          canManageEmployees={canManage && activePermissions.manageSubAccounts}
          onUpdateSubAccounts={handleAttendanceUpdateSubAccounts}
          onUpdateOwnerFingerprint={handleUpdateFingerprint}
          onNotify={(message, tone) => showToast(message, tone || 'success')}
          onClose={closeAttendanceSystem}
        />
      )}

      {isShareModalOpen && (
        <ShareAppModal
          isOpen={isShareModalOpen}
          pharmacyName={location.name}
          product={shareTargetProduct}
          onClose={closeShareModal}
        />
      )}

      {isDbModalOpen && (
        <DatabaseConnectionModal
          isOpen={isDbModalOpen}
          firebaseUser={firebaseUser}
          isCloudAdmin={isCloudAdmin}
          cloudSyncing={cloudSyncing}
          counts={{
            products: products.length,
            eyePrints: eyePrints.length,
            subAccounts: subAccounts.length,
            purchaseOrders: purchaseOrders.length,
            completedOrders: completedOrders.length,
          }}
          onGoogleAdminSignIn={handleGoogleAdminSignIn}
          onGoogleAdminRedirectSignIn={handleStartRedirectSignIn}
          onManualCloudSync={handleManualCloudSync}
          onPullFromCloud={handlePullFromCloud}
          onOpenBackupModal={() => {
            if (!canManage || !activePermissions.exportData) {
              showToast('سجّل الدخول كمدير أولًا لفتح النسخة الاحتياطية JSON.', 'error');
              setAuthModalMode('login');
              return;
            }
            setIsBackupModalOpen(true);
          }}
          onNotify={(message, tone) => showToast(message, tone || 'success')}
          onClose={closeDbModal}
        />
      )}
    </>
  );
}
