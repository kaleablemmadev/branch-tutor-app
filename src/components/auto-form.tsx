'use client';

import * as React from 'react';

// Submits a GET filter form as soon as a value changes, so results update without a button.
export function AutoForm(props: React.FormHTMLAttributes<HTMLFormElement>) {
  return (
    <form
      {...props}
      onChange={(e) => {
        const form = e.currentTarget;
        form.requestSubmit();
      }}
    />
  );
}
