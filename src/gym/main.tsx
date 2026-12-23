import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { gymAddress } from './address'
import { GymPage } from './GymPage'
import { NoPage } from './NoPage'
import { RegisterPage } from './RegisterPage'
import '../index.css'

const root = document.getElementById('root')
if (!root) throw new Error('gym.html has no #root')

const address = gymAddress(location.pathname)
createRoot(root).render(
  <StrictMode>
    {!address && <NoPage />}
    {address && (address.form ? <RegisterPage code={address.code} /> : <GymPage code={address.code} />)}
  </StrictMode>,
)
