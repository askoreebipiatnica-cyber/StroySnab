import { useState, useEffect, useCallback } from 'react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from './useAuth';
import { toast } from 'react-hot-toast';

export function useCompanies() {
  const { profile, selectedCompanyId } = useAuth();
  const [internalCompanies, setInternalCompanies] = useState<any[]>([]);
  const [contractors, setContractors] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [allBudgetCodes, setAllBudgetCodes] = useState<any[]>([]);
  const [companiesLoading, setCompaniesLoading] = useState(true);

  const loadAllData = useCallback(async () => {
    if (!profile) return;
    setCompaniesLoading(true);
    const isSuperWithAll = profile.role === 'super_admin' && !selectedCompanyId;
    const targetCompId = (profile.role === 'super_admin' && selectedCompanyId) ? selectedCompanyId : profile.companyId;

    try {
      // 1. Load internal companies
      const qInternal = isSuperWithAll
        ? query(collection(db, 'internal_companies'))
        : query(
            collection(db, 'internal_companies'), 
            where('companyId', '==', targetCompId)
          );
      const snapInternal = await getDocs(qInternal);
      setInternalCompanies(snapInternal.docs.map(d => ({ id: d.id, ...d.data() })));

      // 2. Load Contractors
      const qContractor = isSuperWithAll
        ? query(collection(db, 'contractors'))
        : query(
            collection(db, 'contractors'), 
            where('companyId', '==', targetCompId)
          );
      const snapContractor = await getDocs(qContractor);
      setContractors(snapContractor.docs.map(d => ({ id: d.id, ...d.data() })));

      // 3. Load Projects (for bindings)
      const qProject = isSuperWithAll
        ? query(collection(db, 'projects'))
        : query(
            collection(db, 'projects'), 
            where('companyId', '==', targetCompId)
          );
      const snapProject = await getDocs(qProject);
      setProjects(snapProject.docs.map(d => ({ id: d.id, ...d.data() })));

      // 4. Load Budget Codes (for performed systems mapping)
      const qBudgetCodes = isSuperWithAll
        ? query(collection(db, 'budget_codes'))
        : query(
            collection(db, 'budget_codes'),
            where('companyId', '==', targetCompId)
          );
      const snapBudgetCodes = await getDocs(qBudgetCodes);
      setAllBudgetCodes(snapBudgetCodes.docs.map(d => ({ id: d.id, ...d.data() })));

    } catch (err) {
      console.error(err);
      toast.error('Ошибка загрузки данных');
    } finally {
      setCompaniesLoading(false);
    }
  }, [profile, selectedCompanyId]);

  useEffect(() => {
    if (profile) {
      loadAllData();
    }
  }, [profile, selectedCompanyId, loadAllData]);

  return {
    internalCompanies,
    contractors,
    projects,
    allBudgetCodes,
    companiesLoading,
    loadAllData,
  };
}
