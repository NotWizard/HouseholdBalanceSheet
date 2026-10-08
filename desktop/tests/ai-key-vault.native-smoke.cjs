// Optional native smoke; synthetic credentials only, isolated temporary userData.
const {app,safeStorage}=require('electron');
const {mkdtempSync,readFileSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const root=mkdtempSync(join(tmpdir(),'homefolio-vault-smoke-'));
app.setName('HomeFolioVaultSmoke');
app.setPath('userData',root);
app.whenReady().then(async()=>{
  const {createAIKeyVault}=await import('../dist/ai-key-vault.js');
  const vault=createAIKeyVault(join(root,'secrets.json'),safeStorage);
  const id='00000000-0000-4000-8000-000000000001';
  const result=vault.save(id,'synthetic-native-test-secret','test-scope');
  assert.equal(vault.get(id,'test-scope'),'synthetic-native-test-secret');
  assert.equal(vault.status(id,'changed-scope').configured,false);
  if(result.storage==='encrypted') assert(!readFileSync(join(root,'secrets.json'),'utf8').includes('synthetic-native-test-secret'));
  console.log(JSON.stringify({nativeVault:'passed',storage:result.storage,isolatedUserData:true}));
  app.exit(0);
}).catch(error=>{console.error(error.message);app.exit(1);});
