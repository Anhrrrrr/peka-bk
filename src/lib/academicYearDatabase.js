import { collection, doc, getDoc, getDocs, runTransaction, serverTimestamp } from 'firebase/firestore';

// The Web SDK cannot read a collection inside a transaction. We first capture
// the roster, then re-read its documents inside the transaction. Every roster
// mutation must also increment the shared version (enforced by Firestore rules),
// so concurrent additions/deletions cannot escape the transaction's read set.
export function academicYearDatabase(firestore) {
  const settingsRef = doc(firestore, 'school_settings', 'academic_year');
  const reference = path => ({ path, id: path.split('/').at(-1) });
  const makeCollection = path => ({
    path, isQuery: true,
    doc: id => reference(id ? `${path}/${id}` : doc(collection(firestore, path)).path),
    where: (field, _operator, value) => ({ path, isQuery: true, field, value }),
  });
  const normalize = snapshot => ({ id: snapshot.id, exists: snapshot.exists(), data: () => snapshot.data() });
  return {
    doc: reference, collection: makeCollection, serverTimestamp,
    async runTransaction(work) {
      for (let attempt = 0; attempt < 4; attempt++) {
        const baseline = (await getDoc(settingsRef)).data() || {};
        const roster = await getDocs(collection(firestore, 'students'));
        try {
          return await runTransaction(firestore, async native => {
            let currentSettings;
            let settingsWrite;
            let rosterChanged = false;
            const tx = {
              async get(ref) {
                if (ref.isQuery) {
                  const candidates = roster.docs.filter(s => !ref.field || s.data()[ref.field] === ref.value);
                  const snapshots = await Promise.all(candidates.map(s => native.get(s.ref)));
                  const docs = snapshots.filter(s => s.exists()).map(normalize);
                  return { docs, empty: docs.length === 0 };
                }
                const snapshot = await native.get(doc(firestore, ref.path));
                if (ref.path === settingsRef.path) {
                  currentSettings = snapshot.data() || {};
                  if ((currentSettings.rosterVersion || 0) !== (baseline.rosterVersion || 0)) {
                    const error = new Error('Daftar siswa berubah saat dimuat. Coba kembali.');
                    error.code = 'roster-changed'; throw error;
                  }
                }
                return normalize(snapshot);
              },
              set(ref, data) {
                if (ref.path === settingsRef.path) { settingsWrite = data; return; }
                if (ref.path.startsWith('students/')) rosterChanged = true;
                native.set(doc(firestore, ref.path), data);
              },
              create(ref, data) { this.set(ref, data); },
              update(ref, data) {
                if (ref.path === settingsRef.path) { settingsWrite = { ...(settingsWrite || currentSettings), ...data }; return; }
                if (ref.path.startsWith('students/')) rosterChanged = true;
                native.update(doc(firestore, ref.path), data);
              },
            };
            const result = await work(tx);
            if (settingsWrite || rosterChanged) native.set(settingsRef, {
              activeYear: '', draftYear: '', ...currentSettings, ...settingsWrite,
              rosterVersion: (currentSettings?.rosterVersion || 0) + (rosterChanged ? 1 : 0),
            });
            return result;
          });
        } catch (error) {
          if (attempt === 3) throw error;
          if (error.code === 'roster-changed') continue;
          // Rules may evaluate against a newer committed year before Firestore
          // reports a conflicting write precondition. Retry only if the shared
          // roster version actually changed; do not mask genuine access errors.
          if (error.code === 'permission-denied') {
            let latest;
            try { latest = (await getDoc(settingsRef)).data() || {}; } catch { throw error; }
            if ((latest.rosterVersion || 0) !== (baseline.rosterVersion || 0)) continue;
          }
          throw error;
        }
      }
    },
  };
}
