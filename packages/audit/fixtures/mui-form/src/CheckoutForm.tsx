import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import SendIcon from '@mui/icons-material/Send'
import { NavigateNext } from '@mui/icons-material'
import { Box, Button, IconButton, TextField, Typography } from '@mui/material'
import styled from '@emotion/styled'
import { useRef, useState } from 'react'

const Summary = styled.aside`
  float: right;
  margin-left: 24px;
  border-left: 1px solid ${({ theme }) => theme.palette.divider};
  text-transform: uppercase;
  letter-spacing: 0.1em;
`

const nameRegex = /^[a-zA-Z ]+$/

export function CheckoutForm({ subtotal }: { subtotal: number }) {
  const [amount, setAmount] = useState(0)
  const [name, setName] = useState('')
  const stripRef = useRef<HTMLDivElement>(null)
  const tax = subtotal * 0.14
  const invalidName = !nameRegex.test(name)

  const next = () => {
    if (stripRef.current) stripRef.current.scrollLeft += 240
  }

  return (
    <Box sx={{ ml: 2, pr: 3, textAlign: 'left' }}>
      <IconButton aria-label="back">
        <ArrowBackIcon />
      </IconButton>
      <Typography variant="overline">Checkout</Typography>
      <TextField label="Name" value={name} error={invalidName} onChange={(e) => setName(e.target.value)} />
      <TextField
        label="Amount"
        type="number"
        value={amount}
        onChange={(e) => setAmount(Number(e.target.value))}
        inputProps={{ maxLength: 8 }}
      />
      <Summary>
        {tax.toLocaleString()} — {new Intl.NumberFormat('ar-EG', { style: 'currency', currency: 'EGP' }).format(subtotal + tax)}
      </Summary>
      <div ref={stripRef} style={{ paddingLeft: 12, left: 0, position: 'relative' }} />
      <Button endIcon={<SendIcon />} onClick={next}>
        Pay
      </Button>
      <NavigateNext sx={{ transform: (theme) => (theme.direction === 'rtl' ? 'scaleX(-1)' : 'none') }} />
    </Box>
  )
}
