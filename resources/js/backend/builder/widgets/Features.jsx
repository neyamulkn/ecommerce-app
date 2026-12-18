import DynamicIcon from '@backend/helpers/DynamicIcon';

export default function Features({ data }) {
  return (
    <section
      className="py-16 px-6"
    >
      <div className="max-w-6xl mx-auto">
        <h2 className="text-4xl font-bold text-center mb-12">{data?.title}</h2>
        <div className="grid md:grid-cols-3 gap-8">
          {data?.features ?  data.features.map((feature, index) => {
            return (
              <div key={index} className="text-center">
                {feature?.icon && (
                  <div className="inline-flex items-center justify-center w-16 h-16 mb-4 bg-blue-100 rounded-full">
                    <DynamicIcon name={feature?.icon} size={32} className="text-blue-600" />
                  </div>
                )}
                <h3 className="text-xl font-semibold mb-2">{feature?.title}</h3>
                <p className="opacity-70">{feature?.description}</p>
              </div>
            );
          }) : ''}
        </div>
      </div>
    </section>
  );
}
