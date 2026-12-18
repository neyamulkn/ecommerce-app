import React, { useRef, useState } from "react";

import { useValidatorHook } from "@backend/hooks/useValidatorHook";

const CustomForm = () => {
    const formRef = useRef();
    const { errors, validateAllInputs } = useValidatorHook(formRef); //call validation hook and destruct errors, validateAllInputs
    const [formData, setFormData] = useState({email:'', password: ''});

    const handleFormData = (e) => {
        const {name, value} = e.target;
        setFormData({ ...formData, [name]:value});
    }

    const handleSubmit = (e) => {
        e.preventDefault();
        const errs = validateAllInputs(); // check all input validation
        if (Object.keys(errs).length > 0) return; // stop submission
        alert("✅ All good! Form submitted successfully.");
    };


  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate>
      <div>
        <label>Name *</label>
        <input onChange={handleFormData}  type="text" name="name" required minLength="3" />
        {errors.name && <p className="error">{errors.name[0]}</p>}
      </div>


      <div>
        <label>Email *</label>
        <input onChange={handleFormData}  type="email" name="email" required />
        {errors.email && <p className="error">{errors.email[0]}</p>}
      </div>


      <div>
        <label>Age (18–60)</label>
        <input onChange={handleFormData} name="age" type="number" required min="18" max="60" />
        {errors.age && <p className="error">{errors.age[0]}</p>}
      </div>


      <div>
        <label>Date of Birth *</label>
        <input onChange={handleFormData}  type="date" data-error="Birthday is required" name="dob" required />
        {errors.dob && <p className="error">{errors.dob[0]}</p>}
      </div>


      <div>
        <label>Gender *</label>
        <label><input onChange={handleFormData}  type="radio" name="gender" value="male" required /> Male</label>
        <label><input onChange={handleFormData}  type="radio" name="gender" value="female" required /> Female</label>
        {errors.gender && <p className="error">{errors.gender[0]}</p>}
      </div>


      <div>
        <label>Hobby *</label>
        <label><input onChange={handleFormData}  type="checkbox" name="hobby" value="male" required /> Football</label>
        <label><input onChange={handleFormData}  type="checkbox" name="hobby" value="female" required /> Cricket</label>
        {errors.hobby && <p className="error">{errors.hobby[0]}</p>}
      </div>


      <div>
        <label>Skills *</label>
        <select onChange={handleFormData}  name="skills" multiple required>
          <option value="react">React</option>
          <option value="laravel">Laravel</option>
          <option value="vue">Vue</option>
        </select>
        {errors.skills && <p className="error">{errors.skills[0]}</p>}
      </div>


      <div>
        <label>Profile Picture *</label>
        <input onChange={handleFormData}  type="file" name="profile_pic" data-max-size="5MB" accept=".png,.jpg" data-error="Profile picture error" required />
        {errors.profile_pic && <p className="error">{errors.profile_pic[0]}</p>}
      </div>


      <div>
        <label>Gallery Picture *</label>
        <input onChange={handleFormData}  type="file" name="gallery" data-max-size="5MB" accept=".png,.jpg" multiple required />
        {errors.gallery && <p className="error">{errors.gallery[0]}</p>}
      </div>

      <div>
        <label>
          <input onChange={handleFormData}  type="checkbox" name="terms" required /> Accept terms
        </label>
        {errors.terms && <p className="error">{errors.terms[0]}</p>}
      </div>


      <button  type="submit">Submit</button>
    </form>

  );
};

export default CustomForm;
